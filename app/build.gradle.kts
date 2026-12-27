// Lumen: an elegant photo-led home screen for the NVIDIA SHIELD TV. Plain Java + WebView, no libraries.
plugins {
    id("com.android.application")
}

// Unsplash access key: env UNSPLASH_ACCESS_KEY (CI secret) or -PunsplashKey=… / gradle.properties. Optional:
// it can also be typed in Lumen's Settings on the TV.
val unsplashKey: String = (System.getenv("UNSPLASH_ACCESS_KEY") ?: (findProperty("unsplashKey") as String?) ?: "")
    .replace("\\", "").replace("\"", "")

// Trakt app (developer.trakt.tv/apps): TRAKT_CLIENT_ID. TRAKT_CLIENT_SECRET only if an older app has one
// (new apps get none since Oct 2026; Lumen signs in with the Client ID alone).
fun secret(env: String, prop: String): String =
    (System.getenv(env) ?: (findProperty(prop) as String?) ?: "").replace("\\", "").replace("\"", "")
val traktId = secret("TRAKT_CLIENT_ID", "traktClientId")
val traktSecret = secret("TRAKT_CLIENT_SECRET", "traktClientSecret")

val ks = System.getenv("LUMEN_KEYSTORE")?.let { file(it) }?.takeIf { it.exists() }

android {
    namespace = "app.lumen.launcher"
    compileSdk = 35

    defaultConfig {
        applicationId = "app.lumen.launcher"
        minSdk = 26          // SHIELD runs Android 11 (API 30)
        targetSdk = 34
        versionCode = 100 + (System.getenv("GITHUB_RUN_NUMBER")?.toIntOrNull() ?: 0)
        versionName = "1.0." + (System.getenv("GITHUB_RUN_NUMBER") ?: "0")
        buildConfigField("String", "UNSPLASH_ACCESS_KEY", "\"$unsplashKey\"")
        buildConfigField("String", "TRAKT_CLIENT_ID", "\"$traktId\"")
        buildConfigField("String", "TRAKT_CLIENT_SECRET", "\"$traktSecret\"")
    }

    buildFeatures {
        buildConfig = true
    }

    signingConfigs {
        if (ks != null) {
            create("release") {
                storeFile = ks
                storeType = "pkcs12"
                storePassword = System.getenv("LUMEN_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("LUMEN_KEY_ALIAS") ?: "lumen"
                keyPassword = System.getenv("LUMEN_KEY_PASSWORD") ?: System.getenv("LUMEN_KEYSTORE_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = if (ks != null) signingConfigs.getByName("release") else signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    lint {
        checkReleaseBuilds = false
        abortOnError = false
    }
}
