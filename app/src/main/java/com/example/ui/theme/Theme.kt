package com.example.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val DarkColorScheme = lightColorScheme(
  primary = FertilaGreenDark,
  onPrimary = Color.White,
  primaryContainer = FertilaGreenContainer,
  onPrimaryContainer = FertilaGreenDark,
  secondary = FertilaAmberAccent,
  onSecondary = Color.White,
  secondaryContainer = FertilaAmberContainer,
  onSecondaryContainer = FertilaOnAmberContainer,
  background = NeutralSurface,
  surface = NeutralWhite,
  onBackground = NeutralDark,
  onSurface = NeutralDark,
  outline = NeutralBorder
)

private val LightColorScheme = lightColorScheme(
  primary = FertilaGreenDark,
  onPrimary = Color.White,
  primaryContainer = FertilaGreenContainer,
  onPrimaryContainer = FertilaOnGreenContainer,
  secondary = FertilaAmberAccent,
  onSecondary = Color.White,
  secondaryContainer = FertilaAmberContainer,
  onSecondaryContainer = FertilaOnAmberContainer,
  background = NeutralSurface,
  surface = NeutralWhite,
  onBackground = NeutralDark,
  onSurface = NeutralDark,
  outline = NeutralBorder
)

@Composable
fun FertilaTheme(
  darkTheme: Boolean = false,
  content: @Composable () -> Unit,
) {
  // Always enforce high contrast clean light color scheme for POS business fidelity
  MaterialTheme(
    colorScheme = LightColorScheme,
    typography = Typography,
    content = content
  )
}
