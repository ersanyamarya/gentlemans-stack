import java.util.Properties

plugins {
    id("com.android.application")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

// The release key (README, "Release signing"). The file is ignored by git and points at a keystore outside the repository.
val keyPropertiesFile = rootProject.file("key.properties")
val keyProperties = Properties().apply {
    if (keyPropertiesFile.exists()) keyPropertiesFile.inputStream().use { load(it) }
}

android {
    namespace = "com.sanyamarya.todo_mobile"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    // resValue below, for the name under the icon.
    buildFeatures {
        resValues = true
    }

    signingConfigs {
        create("release") {
            if (keyPropertiesFile.exists()) {
                storeFile = file(keyProperties.getProperty("storeFile"))
                storePassword = keyProperties.getProperty("storePassword")
                keyAlias = keyProperties.getProperty("keyAlias")
                keyPassword = keyProperties.getProperty("keyPassword")
            }
        }
    }

    defaultConfig {
        // TODO: Specify your own unique Application ID (https://developer.android.com/studio/build/application-id.html).
        applicationId = "com.sanyamarya.gentlemansstack"
        // You can update the following values to match your application needs.
        // For more information, see: https://flutter.dev/to/review-gradle-config.
        minSdk = flutter.minSdkVersion
        targetSdk = flutter.targetSdkVersion
        // Uses the version code from pubspec.yaml. When using split APKs, 1000 * ABI_VERSION
        // is added automatically by Flutter. (https://developer.android.com/studio/build/configure-apk-splits#configure-APK-versions)
        // You can force using the value of versionCode by specifying the `-P force-version-code-ignoring-abi=true`
        // flag during build.
        versionCode = flutter.versionCode
        versionName = flutter.versionName
    }

    // `development` is the default (pubspec.yaml) and installs beside `production`. A release build type has no signing
    // config of its own, so each flavor's applies to it; debug and profile builds always use the debug key.
    flavorDimensions += "environment"
    productFlavors {
        create("development") {
            dimension = "environment"
            applicationIdSuffix = ".dev"
            resValue("string", "app_name", "Todo Mobile Dev")
            signingConfig = signingConfigs.getByName("debug")
        }
        create("production") {
            dimension = "environment"
            resValue("string", "app_name", "Todo Mobile")
            signingConfig = signingConfigs.getByName("release")
        }
    }
}

// Every production build checks its addresses and entry point, and a release one needs the release key.
val checkProductionConfig = tasks.register<Exec>("checkProductionConfig") {
    val local = Properties().apply { rootProject.file("local.properties").inputStream().use { load(it) } }
    val windows = System.getProperty("os.name").startsWith("Windows")
    workingDir = file("../..")
    commandLine(
        "${local.getProperty("flutter.sdk")}/bin/${if (windows) "dart.bat" else "dart"}",
        "tool/check_build_config.dart",
        "--production",
        "--dart-defines", (project.findProperty("dart-defines") ?: "").toString(),
        "--target", (project.findProperty("target") ?: "").toString(),
    )
}

tasks.configureEach {
    if (name.startsWith("preProduction") && name.endsWith("Build")) dependsOn(checkProductionConfig)
    if (name == "preProductionReleaseBuild") {
        val signed = keyPropertiesFile.exists()
        doFirst {
            if (!signed) {
                throw GradleException("A production release needs android/key.properties (README, \"Release signing\").")
            }
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

flutter {
    source = "../.."
}
