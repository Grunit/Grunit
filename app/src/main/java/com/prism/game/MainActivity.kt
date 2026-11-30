package com.prism.game

import android.graphics.Color
import android.os.Bundle
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback

class MainActivity : ComponentActivity() {
    private var gameView: WebView? = null

    private fun createGameView(): WebView {
        return WebView(this).apply {
            setBackgroundColor(Color.rgb(9, 13, 30))
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = true
            settings.allowContentAccess = true
            settings.setSupportZoom(false)
            settings.builtInZoomControls = false
            settings.displayZoomControls = false
            webViewClient = object : WebViewClient() {
                override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                    (view.parent as? android.view.ViewGroup)?.removeView(view)
                    view.destroy()
                    val replacement = createGameView()
                    gameView = replacement
                    setContentView(replacement)
                    replacement.loadUrl("file:///android_asset/prism/index.html")
                    return true
                }
            }
            webChromeClient = WebChromeClient()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = Color.rgb(9, 13, 30)
        window.navigationBarColor = Color.rgb(9, 13, 30)
        window.setSoftInputMode(android.view.WindowManager.LayoutParams.SOFT_INPUT_ADJUST_NOTHING)

        val view = createGameView()
        gameView = view
        setContentView(view)

        // Always load the local game entry point. Restoring a stale WebView file
        // navigation state could leave the app on a blank page after relaunch.
        view.loadUrl("file:///android_asset/prism/index.html")

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                val current = gameView
                if (current?.canGoBack() == true) current.goBack() else finish()
            }
        })
    }

    override fun onPause() {
        gameView?.onPause()
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        gameView?.onResume()
    }

    override fun onDestroy() {
        gameView?.apply {
            stopLoading()
            loadUrl("about:blank")
            destroy()
        }
        gameView = null
        super.onDestroy()
    }
}
