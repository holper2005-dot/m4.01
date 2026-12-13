plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.hollowwatch.game"
    compileSdk = 34
    defaultConfig {
        applicationId = "com.hollowwatch.game"
        minSdk = 26
        targetSdk = 34
        versionCode = 4
        versionName = "0.4.0"
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    buildTypes { release { isMinifyEnabled = false } }
    // The complete HTML5 game is packaged under assets/www/.
    // Keep the generated directory as the Android assets source root.
    sourceSets.getByName("main").assets.srcDir(layout.buildDirectory.dir("generated/webassets"))
}

dependencies {
    implementation("androidx.webkit:webkit:1.11.0")
}

// Resolve /hollow-watch/web from the Android root project directory.
val webProjectDir = rootProject.projectDir.parentFile.resolve("web")
val generatedWebAssetsDir = layout.buildDirectory.dir("generated/webassets")
val generatedWebRoot = generatedWebAssetsDir.map { it.dir("www") }

// Sync (rather than a partial copy) so every build contains the current web project.
val copyWebAssets by tasks.registering(Sync::class) {
    from(webProjectDir)
    into(generatedWebRoot)
}

// Fail the Android build early if the HTML entry point or bundled game is missing.
val verifyWebAssets by tasks.registering {
    dependsOn(copyWebAssets)
    doLast {
        val indexFile = generatedWebRoot.get().file("index.html").asFile
        val appBundle = generatedWebRoot.get().file("dist/app.js").asFile
        check(indexFile.isFile) {
            "Missing Android web entry point: ${indexFile.absolutePath}. Check the web asset copy task."
        }
        check(appBundle.isFile && appBundle.length() > 0L) {
            "Missing or empty game bundle: ${appBundle.absolutePath}. Run npm run build before assembling the APK."
        }
    }
}

// Explicitly wire asset preparation into both the normal Android build and asset merge.
tasks.matching { it.name == "preBuild" }.configureEach {
    dependsOn(verifyWebAssets)
}
tasks.configureEach {
    if (name.startsWith("merge") && name.endsWith("Assets")) {
        dependsOn(verifyWebAssets)
    }
}
