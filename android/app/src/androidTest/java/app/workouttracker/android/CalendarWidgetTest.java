package app.workouttracker.android;

import static org.junit.Assert.*;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Color;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.util.Collections;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class CalendarWidgetTest {
    @Test
    public void bothSizesHaveRoundedTranslucentTintedEdgesInBothThemes() {
        Context context = InstrumentationRegistry.getInstrumentation().getTargetContext();
        for (boolean compact : new boolean[]{true, false}) {
            for (boolean night : new boolean[]{true, false}) {
                int size = compact ? 140 : 280;
                Bitmap image = CalendarWidgetProvider.render(context, Collections.emptyMap(), size, size, night, compact);
                int w = image.getWidth();
                assertEquals(0, Color.alpha(image.getPixel(0, 0)));
                // Sample above the header, away from the rim and rounded corners.
                int left = image.getPixel(w / 4, w / 30);
                int right = image.getPixel(3 * w / 4, w / 30);
                assertTrue(Color.alpha(left) > 0 && Color.alpha(left) < 255);
                assertNotEquals(left, right);
                assertEquals(night, Color.red(left) < 128);
            }
        }
    }
}
