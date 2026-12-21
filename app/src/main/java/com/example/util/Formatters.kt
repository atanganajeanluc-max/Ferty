package com.example.util

import java.text.DecimalFormat
import java.text.DecimalFormatSymbols
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

object Formatters {
  private val cfaFormat: DecimalFormat by lazy {
    val symbols = DecimalFormatSymbols(Locale.FRENCH).apply {
      groupingSeparator = ' '
    }
    DecimalFormat("#,##0", symbols)
  }

  private val qtyFormat: DecimalFormat by lazy {
    val symbols = DecimalFormatSymbols(Locale.FRENCH).apply {
      groupingSeparator = ' '
      decimalSeparator = ','
    }
    DecimalFormat("#,##0.##", symbols)
  }

  private val dateFormat = SimpleDateFormat("dd/MM/yyyy HH:mm", Locale.FRENCH)
  private val shortDateFormat = SimpleDateFormat("dd/MM/yyyy", Locale.FRENCH)
  private val timeFormat = SimpleDateFormat("HH:mm", Locale.FRENCH)

  fun formatCurrency(amount: Long, currency: String = "FCFA"): String {
    return "${cfaFormat.format(amount)} $currency"
  }

  fun formatQuantity(quantity: Double, unit: String = ""): String {
    val formatted = qtyFormat.format(quantity)
    return if (unit.isNotBlank()) "$formatted $unit" else formatted
  }

  fun formatDate(timestamp: Long): String {
    return dateFormat.format(Date(timestamp))
  }

  fun formatShortDate(timestamp: Long): String {
    return shortDateFormat.format(Date(timestamp))
  }

  fun formatTime(timestamp: Long): String {
    return timeFormat.format(Date(timestamp))
  }
}
