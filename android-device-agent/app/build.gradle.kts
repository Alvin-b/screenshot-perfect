plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.korapay.paygo.dpc"
    compileSdk = 34

    buildFeatures {
        buildConfig = true
    }

    val releaseStoreFile = providers.gradleProperty("PAYGO_RELEASE_STORE_FILE")
        .orElse(providers.environmentVariable("PAYGO_RELEASE_STORE_FILE")).orNull
    val releaseStorePassword = providers.gradleProperty("PAYGO_RELEASE_STORE_PASSWORD")
        .orElse(providers.environmentVariable("PAYGO_RELEASE_STORE_PASSWORD")).orNull
    val releaseKeyAlias = providers.gradleProperty("PAYGO_RELEASE_KEY_ALIAS")
        .orElse(providers.environmentVariable("PAYGO_RELEASE_KEY_ALIAS")).orNull
    val releaseKeyPassword = providers.gradleProperty("PAYGO_RELEASE_KEY_PASSWORD")
        .orElse(providers.environmentVariable("PAYGO_RELEASE_KEY_PASSWORD")).orNull
    val releaseCertSha256 = providers.gradleProperty("PAYGO_PRODUCTION_CERT_SHA256")
        .orElse(providers.environmentVariable("PAYGO_PRODUCTION_CERT_SHA256"))
        .orElse("").get()
    val releaseSigningConfigured = !releaseStoreFile.isNullOrBlank() &&
        !releaseStorePassword.isNullOrBlank() &&
        !releaseKeyAlias.isNullOrBlank() &&
        !releaseKeyPassword.isNullOrBlank() &&
        releaseCertSha256.matches(Regex("(?i)[0-9a-f:]{64,95}"))

    signingConfigs {
        create("release") {
            if (releaseSigningConfigured) {
                storeFile = file(releaseStoreFile!!)
                storePassword = releaseStorePassword
                keyAlias = releaseKeyAlias
                keyPassword = releaseKeyPassword
            }
        }
    }

    defaultConfig {
        applicationId = "com.korapay.paygo.dpc"
        minSdk = 26
        targetSdk = 34
        versionCode = 1
        versionName = "1.0.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            signingConfig = signingConfigs.getByName("release")
            buildConfigField("String", "EXPECTED_RELEASE_CERT_SHA256", "\"$releaseCertSha256\"")
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
        debug {
            isMinifyEnabled = false
            buildConfigField("String", "EXPECTED_RELEASE_CERT_SHA256", "\"\"")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    tasks.configureEach {
        if (name == "assembleRelease" || name.startsWith("bundleRelease")) {
            doFirst {
                if (!releaseSigningConfigured) {
                    throw GradleException(
                        "Production release signing is not configured. Set PAYGO_RELEASE_STORE_FILE, " +
                            "PAYGO_RELEASE_STORE_PASSWORD, PAYGO_RELEASE_KEY_ALIAS, PAYGO_RELEASE_KEY_PASSWORD, " +
                            "and PAYGO_PRODUCTION_CERT_SHA256 through a secure build environment."
                    )
                }
            }
        }
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
}
