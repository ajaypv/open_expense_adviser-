package com.expensetracker.app

import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.google.android.play.core.appupdate.AppUpdateInfo
import com.google.android.play.core.appupdate.AppUpdateManager
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.appupdate.AppUpdateOptions
import com.google.android.play.core.install.InstallStateUpdatedListener
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.InstallStatus
import com.google.android.play.core.install.model.UpdateAvailability

/**
 * Google Play in-app updates (https://developer.android.com/guide/playcore/in-app-updates): the app asks Play whether a newer version is out, and
 * Play downloads and installs it without leaving the app. A flexible update downloads in the background and finishes on a restart the person
 * chooses; an immediate one (for a release marked high priority in Play) takes the screen until it is done. Only an install that came from Play can
 * do this: a downloaded APK gets an answer saying so, and the web side falls back to its older text.
 */
@CapacitorPlugin(name = "PlayUpdate")
class PlayUpdatePlugin : Plugin() {
    private val manager: AppUpdateManager by lazy { AppUpdateManagerFactory.create(context) }

    private val listener = InstallStateUpdatedListener { state ->
        notifyListeners(
            "state",
            JSObject()
                .put("status", statusName(state.installStatus()))
                .put("downloaded", state.bytesDownloaded())
                .put("total", state.totalBytesToDownload()),
        )
    }

    private fun statusName(s: Int) = when (s) {
        InstallStatus.PENDING -> "pending"
        InstallStatus.DOWNLOADING -> "downloading"
        InstallStatus.DOWNLOADED -> "downloaded"
        InstallStatus.INSTALLING -> "installing"
        InstallStatus.INSTALLED -> "installed"
        InstallStatus.FAILED -> "failed"
        InstallStatus.CANCELED -> "cancelled"
        else -> "none"
    }

    private fun describe(i: AppUpdateInfo): JSObject {
        val available = i.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE
        return JSObject()
            .put("available", available)
            .put("versionCode", if (available) i.availableVersionCode() else 0)
            .put("staleDays", i.clientVersionStalenessDays() ?: -1)
            .put("priority", i.updatePriority())
            .put("flexible", i.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE))
            .put("immediate", i.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE))
            .put("status", statusName(i.installStatus()))
            .put("inProgress", i.updateAvailability() == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS)
    }

    /** Asks Play about a newer version. Answers `{ error }` instead of failing when Play cannot say (a side-loaded app, an account that does not own the app). */
    @PluginMethod
    fun check(call: PluginCall) {
        manager.appUpdateInfo
            .addOnSuccessListener { call.resolve(describe(it)) }
            .addOnFailureListener { call.resolve(JSObject().put("available", false).put("error", it.message ?: "Play could not check.")) }
    }

    /** Starts the update: `type` is "flexible" (the default) or "immediate". Resolves with `accepted`, `cancelled` or `failed` once the person has answered Play's dialog. */
    @PluginMethod
    fun start(call: PluginCall) {
        val immediate = call.getString("type") == "immediate"
        val type = if (immediate) AppUpdateType.IMMEDIATE else AppUpdateType.FLEXIBLE
        val act = activity
        if (act == null) { call.reject("The app is not on screen.", "PLAY_UPDATE_NO_ACTIVITY"); return }
        manager.appUpdateInfo
            .addOnSuccessListener { info ->
                if (info.updateAvailability() != UpdateAvailability.UPDATE_AVAILABLE || !info.isUpdateTypeAllowed(type)) {
                    call.resolve(JSObject().put("result", "unavailable"))
                    return@addOnSuccessListener
                }
                if (!immediate) manager.registerListener(listener)
                manager.startUpdateFlow(info, act, AppUpdateOptions.newBuilder(type).build())
                    .addOnSuccessListener { code ->
                        call.resolve(JSObject().put("result", when (code) { android.app.Activity.RESULT_OK -> "accepted"; android.app.Activity.RESULT_CANCELED -> "cancelled"; else -> "failed" }))
                    }
                    .addOnFailureListener { call.resolve(JSObject().put("result", "failed").put("error", it.message)) }
            }
            .addOnFailureListener { call.resolve(JSObject().put("result", "failed").put("error", it.message)) }
    }

    /** Installs a flexible update that has finished downloading. The app restarts. */
    @PluginMethod
    fun complete(call: PluginCall) {
        manager.completeUpdate()
        call.resolve()
    }

    /** Coming back to the app: an immediate update that was under way carries on, and a download that finished while away is announced. */
    override fun handleOnResume() {
        super.handleOnResume()
        manager.appUpdateInfo.addOnSuccessListener { info ->
            if (info.installStatus() == InstallStatus.DOWNLOADED) {
                notifyListeners("state", JSObject().put("status", "downloaded"))
            } else if (info.updateAvailability() == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS) {
                activity?.let { manager.startUpdateFlow(info, it, AppUpdateOptions.newBuilder(AppUpdateType.IMMEDIATE).build()) }
            }
        }
    }
}
