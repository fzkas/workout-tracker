package app.workouttracker.android

import androidx.activity.result.ActivityResult
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.WeightRecord
import androidx.health.connect.client.records.metadata.Metadata
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import androidx.health.connect.client.units.Mass
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.ZoneId

/**
 * Health Connect bridge: write finished workouts, read and write body weight.
 * Weights cross the bridge in kilograms; the web app converts for lb users.
 */
@CapacitorPlugin(name = "HealthConnect")
class HealthConnectPlugin : Plugin() {
    private val scope = CoroutineScope(Dispatchers.Main + SupervisorJob())
    private val permissions = setOf(
        HealthPermission.getWritePermission(ExerciseSessionRecord::class),
        HealthPermission.getReadPermission(WeightRecord::class),
        HealthPermission.getWritePermission(WeightRecord::class),
    )

    private fun available() = HealthConnectClient.getSdkStatus(context) == HealthConnectClient.SDK_AVAILABLE
    private fun client() = HealthConnectClient.getOrCreate(context)
    private fun offset(t: Instant) = ZoneId.systemDefault().rules.getOffset(t)

    private fun guarded(call: PluginCall, block: suspend () -> Unit) {
        if (!available()) { call.reject("Health Connect is not available on this phone", "UNAVAILABLE"); return }
        scope.launch {
            try { block() } catch (e: SecurityException) { call.reject("Health Connect permission missing", "PERMISSION") } catch (e: Exception) { call.reject(e.message ?: "Health Connect error") }
        }
    }

    @PluginMethod
    fun status(call: PluginCall) {
        val status = HealthConnectClient.getSdkStatus(context)
        val ret = JSObject()
        ret.put("available", status == HealthConnectClient.SDK_AVAILABLE)
        ret.put("updateRequired", status == HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED)
        if (status != HealthConnectClient.SDK_AVAILABLE) { ret.put("granted", false); call.resolve(ret); return }
        scope.launch {
            val granted = try { client().permissionController.getGrantedPermissions() } catch (e: Exception) { emptySet() }
            ret.put("granted", granted.containsAll(permissions))
            call.resolve(ret)
        }
    }

    /** Opens the Health Connect permission screen. */
    @PluginMethod
    fun connect(call: PluginCall) {
        if (!available()) { call.reject("Health Connect is not available on this phone", "UNAVAILABLE"); return }
        val intent = PermissionController.createRequestPermissionResultContract().createIntent(context, permissions)
        startActivityForResult(call, intent, "onPermissionResult")
    }

    @ActivityCallback
    private fun onPermissionResult(call: PluginCall, result: ActivityResult) {
        scope.launch {
            val granted = try { client().permissionController.getGrantedPermissions() } catch (e: Exception) { emptySet() }
            val ret = JSObject()
            ret.put("granted", granted.containsAll(permissions))
            call.resolve(ret)
        }
    }

    @PluginMethod
    fun writeWorkout(call: PluginCall) = guarded(call) {
        val start = Instant.ofEpochMilli(call.getLong("start") ?: 0L)
        var end = Instant.ofEpochMilli(call.getLong("end") ?: 0L)
        if (!end.isAfter(start)) end = start.plusSeconds(60)
        val record = ExerciseSessionRecord(
            startTime = start, startZoneOffset = offset(start),
            endTime = end, endZoneOffset = offset(end),
            metadata = call.getString("id")?.let { Metadata.manualEntry(clientRecordId = it) } ?: Metadata.manualEntry(),
            exerciseType = ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING,
            title = call.getString("title"),
            notes = call.getString("notes"),
        )
        client().insertRecords(listOf(record))
        call.resolve()
    }

    @PluginMethod
    fun writeWeight(call: PluginCall) = guarded(call) {
        val kg = call.getDouble("kg") ?: run { call.reject("kg missing"); return@guarded }
        val time = Instant.ofEpochMilli(call.getLong("time") ?: System.currentTimeMillis())
        client().insertRecords(listOf(WeightRecord(time = time, zoneOffset = offset(time), weight = Mass.kilograms(kg), metadata = Metadata.manualEntry())))
        call.resolve()
    }

    @PluginMethod
    fun readWeights(call: PluginCall) = guarded(call) {
        val since = Instant.ofEpochMilli(call.getLong("since") ?: (System.currentTimeMillis() - 365L * 864e5.toLong()))
        val res = client().readRecords(ReadRecordsRequest(recordType = WeightRecord::class, timeRangeFilter = TimeRangeFilter.after(since)))
        val arr = JSArray()
        res.records.forEach { r ->
            val o = JSObject()
            o.put("time", r.time.toEpochMilli())
            o.put("kg", r.weight.inKilograms)
            o.put("source", r.metadata.dataOrigin.packageName)
            arr.put(o)
        }
        val ret = JSObject()
        ret.put("weights", arr)
        call.resolve(ret)
    }
}
