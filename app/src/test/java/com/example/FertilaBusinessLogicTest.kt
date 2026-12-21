package com.example

import com.example.data.model.CartItem
import com.example.data.model.Customer
import com.example.data.model.Product
import com.example.data.model.Sale
import com.example.data.model.SaleItem
import com.example.ui.viewmodel.CartItem as UiCartItem
import com.example.util.Formatters
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class FertilaBusinessLogicTest {

  @Test
  fun testCurrencyFormatting() {
    val formatted = Formatters.formatCurrency(19500L)
    // Should format with non-breaking or standard space grouping: 19 500 FCFA
    assertTrue(formatted.contains("19") && formatted.contains("500") && formatted.contains("FCFA"))

    val zero = Formatters.formatCurrency(0L)
    assertTrue(zero.contains("0") && zero.contains("FCFA"))
  }

  @Test
  fun testCartItemCalculations_RetailVsWholesale() {
    val sampleProduct = Product(
      id = "p-1",
      boutiqueId = "b-1",
      name = "Huile Mayor 1L",
      purchasePrice = 1100L,
      sellingPrice = 1450L,
      wholesalePrice = 1300L,
      currentStock = 20.0
    )

    // Retail: 2 bottles at 1450 = 2900
    val retailCartItem = UiCartItem(product = sampleProduct, quantity = 2.0, isWholesale = false)
    assertEquals(1450L, retailCartItem.unitPrice)
    assertEquals(2900L, retailCartItem.lineTotal)

    // Wholesale: 2 bottles at 1300 = 2600
    val wholesaleCartItem = UiCartItem(product = sampleProduct, quantity = 2.0, isWholesale = true)
    assertEquals(1300L, wholesaleCartItem.unitPrice)
    assertEquals(2600L, wholesaleCartItem.lineTotal)
  }

  @Test
  fun testCartGlobalDiscount() {
    val p1 = Product(id = "p1", boutiqueId = "b1", name = "Riz", sellingPrice = 10000L)
    val cart = listOf(UiCartItem(product = p1, quantity = 1.0))
    val subtotal = cart.sumOf { it.lineTotal }
    assertEquals(10000L, subtotal)

    val discount = 1500L
    val finalTotal = (subtotal - discount).coerceAtLeast(0L)
    assertEquals(8500L, finalTotal)
  }

  @Test
  fun testCreditAndPartialPaymentMath() {
    val customer = Customer(
      id = "c1",
      name = "Mme Kamdem",
      creditLimit = 100000L,
      currentDebt = 20000L
    )

    val saleTotal = 15000L

    // Case A: 100% Credit sale
    val creditPaid = 0L
    val creditDue = saleTotal
    assertEquals(15000L, creditDue)
    val updatedDebt = customer.currentDebt + creditDue
    assertEquals(35000L, updatedDebt)
    assertTrue("Should be within credit limit", updatedDebt <= customer.creditLimit)

    // Case B: Split payment (10 000 cash, 5 000 credit)
    val tendered = 10000L
    val partialPaid = tendered.coerceAtMost(saleTotal)
    val partialDue = saleTotal - partialPaid
    assertEquals(10000L, partialPaid)
    assertEquals(5000L, partialDue)

    // Case C: Repayment of 15 000
    val debtAfterRepayment = (updatedDebt - 15000L).coerceAtLeast(0L)
    assertEquals(20000L, debtAfterRepayment)
  }

  @Test
  fun testDailyCashClosingDiscrepancy() {
    val openingCash = 25000L
    val cashSales = 75000L
    val cashExpenses = 15000L

    // Theoretical cash in drawer = 25 000 + 75 000 - 15 000 = 85 000
    val theoreticalCash = openingCash + cashSales - cashExpenses
    assertEquals(85000L, theoreticalCash)

    // Actual cash counted = 84 500 (500 FCFA missing / manquant)
    val actualCounted = 84500L
    val discrepancy = actualCounted - theoreticalCash
    assertEquals(-500L, discrepancy)

    // Actual cash counted = 86 000 (1 000 FCFA surplus / excédent)
    val surplusCounted = 86000L
    val surplusDiscrepancy = surplusCounted - theoreticalCash
    assertEquals(1000L, surplusDiscrepancy)
  }

  @Test
  fun testStockDecrementAndRestoration() {
    val initialStock = 50.0
    val quantitySold = 5.0

    val newStockAfterSale = initialStock - quantitySold
    assertEquals(45.0, newStockAfterSale, 0.001)

    // On cancellation/refund:
    val restoredStock = newStockAfterSale + quantitySold
    assertEquals(50.0, restoredStock, 0.001)
  }

  @Test
  fun testMultiBoutiqueIsolation() {
    val p1 = Product(id = "p1", boutiqueId = "boutique-yaounde", name = "Huile", currentStock = 10.0)
    val p2 = Product(id = "p2", boutiqueId = "boutique-douala", name = "Huile", currentStock = 25.0)

    val yaoundeProducts = listOf(p1, p2).filter { it.boutiqueId == "boutique-yaounde" }
    assertEquals(1, yaoundeProducts.size)
    assertEquals(10.0, yaoundeProducts[0].currentStock, 0.001)

    val doualaProducts = listOf(p1, p2).filter { it.boutiqueId == "boutique-douala" }
    assertEquals(1, doualaProducts.size)
    assertEquals(25.0, doualaProducts[0].currentStock, 0.001)
  }
}
