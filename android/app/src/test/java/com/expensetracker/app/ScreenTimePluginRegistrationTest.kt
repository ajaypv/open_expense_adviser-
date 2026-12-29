package com.expensetracker.app

import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import org.junit.Assert.assertNotNull
import org.junit.Test

class ScreenTimePluginRegistrationTest {
    @Test fun exposesBedtimeUsageAsAPluginMethod() {
        val method = ScreenTimePlugin::class.java.getDeclaredMethod("readBeforeSleep", PluginCall::class.java)
        assertNotNull(method.getAnnotation(PluginMethod::class.java))
    }
}
