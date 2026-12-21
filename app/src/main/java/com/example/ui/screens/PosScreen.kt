package com.example.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Clear
import androidx.compose.material.icons.filled.CreditCard
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Money
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.PhoneAndroid
import androidx.compose.material.icons.filled.QrCodeScanner
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.ShoppingCart
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.model.Customer
import com.example.data.model.Product
import com.example.ui.components.BarcodeScannerDialog
import com.example.ui.theme.FertilaAmberAccent
import com.example.ui.theme.FertilaAmberContainer
import com.example.ui.theme.FertilaGreenContainer
import com.example.ui.theme.FertilaGreenDark
import com.example.ui.theme.FertilaGreenLight
import com.example.ui.theme.FertilaGreenPrimary
import com.example.ui.theme.FertilaOnAmberContainer
import com.example.ui.theme.FertilaOnGreenContainer
import com.example.ui.theme.MoMoYellow
import com.example.ui.theme.NeutralBorder
import com.example.ui.theme.OrangeMoneyColor
import com.example.ui.theme.StatusRed
import com.example.ui.viewmodel.FertilaViewModel
import com.example.util.Formatters

@Composable
fun PosScreen(viewModel: FertilaViewModel) {
  val products by viewModel.products.collectAsState()
  val cart by viewModel.cart.collectAsState()
  val selectedCustomer by viewModel.selectedCustomer.collectAsState()
  val customers by viewModel.customers.collectAsState()
  val paymentMethod by viewModel.paymentMethod.collectAsState()
  val amountTendered by viewModel.amountTendered.collectAsState()
  val globalDiscount by viewModel.cartGlobalDiscount.collectAsState()

  var searchQuery by remember { mutableStateOf("") }
  var selectedCategory by remember { mutableStateOf("Tous") }
  var showBarcodeDialog by remember { mutableStateOf(false) }
  var showCustomerSelectDialog by remember { mutableStateOf(false) }
  var showDiscountDialog by remember { mutableStateOf(false) }

  // Extract categories
  val categories = remember(products) {
    listOf("Tous") + products.map { it.category }.distinct()
  }

  // Filtered products
  val filteredProducts = remember(products, searchQuery, selectedCategory) {
    products.filter { p ->
      val matchesCategory = selectedCategory == "Tous" || p.category == selectedCategory
      val matchesSearch = searchQuery.isBlank() ||
        p.name.contains(searchQuery, ignoreCase = true) ||
        p.barcode.contains(searchQuery, ignoreCase = true) ||
        p.sku.contains(searchQuery, ignoreCase = true)
      matchesCategory && matchesSearch
    }
  }

  // Cart calculations
  val subtotal = cart.sumOf { it.lineTotal }
  val totalAfterDiscount = (subtotal - globalDiscount).coerceAtLeast(0L)
  val changeGiven = (amountTendered - totalAfterDiscount).coerceAtLeast(0L)

  Column(
    modifier = Modifier
      .fillMaxSize()
      .background(Color(0xFFF8FAFC))
  ) {
    // 1. Search Bar & Barcode Scanner Trigger
    Row(
      modifier = Modifier
        .fillMaxWidth()
        .padding(horizontal = 12.dp, vertical = 8.dp),
      verticalAlignment = Alignment.CenterVertically,
      horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
      OutlinedTextField(
        value = searchQuery,
        onValueChange = { searchQuery = it },
        placeholder = { Text("Rechercher produit, code-barres...", fontSize = 13.sp) },
        leadingIcon = {
          Icon(imageVector = Icons.Default.Search, contentDescription = null, tint = Color.Gray)
        },
        trailingIcon = {
          if (searchQuery.isNotEmpty()) {
            IconButton(onClick = { searchQuery = "" }) {
              Icon(imageVector = Icons.Default.Clear, contentDescription = "Effacer")
            }
          }
        },
        singleLine = true,
        modifier = Modifier.weight(1f)
      )

      Button(
        onClick = { showBarcodeDialog = true },
        colors = ButtonDefaults.buttonColors(containerColor = FertilaGreenPrimary),
        shape = RoundedCornerShape(10.dp),
        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 12.dp)
      ) {
        Icon(imageVector = Icons.Default.QrCodeScanner, contentDescription = "Scan")
        Spacer(modifier = Modifier.width(4.dp))
        Text("Scan", fontSize = 12.sp)
      }
    }

    // 2. Category Filter Chips
    LazyRow(
      modifier = Modifier
        .fillMaxWidth()
        .padding(horizontal = 12.dp, vertical = 2.dp),
      horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) {
      items(categories) { category ->
        FilterChip(
          selected = selectedCategory == category,
          onClick = { selectedCategory = category },
          label = { Text(category, fontSize = 12.sp) },
          colors = FilterChipDefaults.filterChipColors(
            selectedContainerColor = FertilaGreenPrimary,
            selectedLabelColor = Color.White
          )
        )
      }
    }

    var activePosTab by remember { mutableIntStateOf(0) } // 0: Articles, 1: Panier

    // 2b. Tab selector between Articles & Panier
    TabRow(
      selectedTabIndex = activePosTab,
      containerColor = Color.White,
      contentColor = FertilaGreenPrimary,
      modifier = Modifier.padding(horizontal = 12.dp, vertical = 2.dp)
    ) {
      Tab(
        selected = activePosTab == 0,
        onClick = { activePosTab = 0 },
        text = {
          Text(
            text = "Articles (${filteredProducts.size})",
            fontSize = 12.sp,
            fontWeight = if (activePosTab == 0) FontWeight.Bold else FontWeight.Medium,
            color = if (activePosTab == 0) FertilaGreenDark else Color(0xFF64748B)
          )
        }
      )
      Tab(
        selected = activePosTab == 1,
        onClick = { activePosTab = 1 },
        text = {
          Text(
            text = if (cart.isEmpty()) "Panier (0)" else "Panier (${cart.size}) • ${Formatters.formatCurrency(totalAfterDiscount)}",
            fontSize = 12.sp,
            fontWeight = if (activePosTab == 1) FontWeight.Bold else FontWeight.Medium,
            color = if (activePosTab == 1) FertilaGreenDark else if (cart.isNotEmpty()) FertilaGreenPrimary else Color(0xFF64748B)
          )
        }
      )
    }

    if (activePosTab == 0) {
      // TAB 0: Product Catalog (Full Width, clear legible layout)
      Box(
        modifier = Modifier
          .fillMaxWidth()
          .weight(1f)
      ) {
        LazyColumn(
          modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 12.dp, vertical = 6.dp),
          verticalArrangement = Arrangement.spacedBy(8.dp),
          contentPadding = PaddingValues(bottom = if (cart.isNotEmpty()) 70.dp else 12.dp)
        ) {
          items(filteredProducts) { product ->
            ProductPosCard(
              product = product,
              onAddToCart = { isWholesale ->
                viewModel.addToCart(product, 1.0, isWholesale)
              }
            )
          }
        }

        // Floating quick checkout banner when cart has items
        if (cart.isNotEmpty()) {
          Surface(
            shape = RoundedCornerShape(12.dp),
            color = FertilaGreenDark,
            shadowElevation = 8.dp,
            modifier = Modifier
              .align(Alignment.BottomCenter)
              .fillMaxWidth()
              .padding(12.dp)
              .clickable { activePosTab = 1 }
          ) {
            Row(
              modifier = Modifier.padding(horizontal = 16.dp, vertical = 12.dp),
              horizontalArrangement = Arrangement.SpaceBetween,
              verticalAlignment = Alignment.CenterVertically
            ) {
              Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(
                  imageVector = Icons.Default.ShoppingCart,
                  contentDescription = null,
                  tint = Color.White,
                  modifier = Modifier.size(20.dp)
                )
                Spacer(modifier = Modifier.width(8.dp))
                Text(
                  text = "${cart.sumOf { it.quantity.toInt() }} art. • ${Formatters.formatCurrency(totalAfterDiscount)}",
                  color = Color.White,
                  fontWeight = FontWeight.Bold,
                  fontSize = 14.sp
                )
              }
              Text(
                text = "Voir le panier →",
                color = FertilaGreenLight,
                fontWeight = FontWeight.Black,
                fontSize = 13.sp
              )
            }
          }
        }
      }
    } else {
      // TAB 1: Active Cart (Full Width, clear buttons and payment flow)
      Surface(
        modifier = Modifier
          .fillMaxWidth()
          .weight(1f)
          .padding(horizontal = 12.dp, vertical = 6.dp),
        shape = RoundedCornerShape(12.dp),
        color = Color.White,
        shadowElevation = 2.dp,
        border = androidx.compose.foundation.BorderStroke(1.dp, NeutralBorder)
      ) {
        Column(
          modifier = Modifier
            .fillMaxSize()
            .padding(12.dp)
        ) {
          // Cart Header
          Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
          ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
              Icon(
                imageVector = Icons.Default.ShoppingCart,
                contentDescription = null,
                tint = FertilaGreenPrimary,
                modifier = Modifier.size(20.dp)
              )
              Spacer(modifier = Modifier.width(6.dp))
              Text(
                text = "Panier en cours (${cart.size})",
                fontWeight = FontWeight.Bold,
                fontSize = 15.sp,
                color = Color(0xFF0F172A)
              )
            }
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
              TextButton(onClick = { activePosTab = 0 }) {
                Text("+ Ajouter", fontSize = 12.sp, color = FertilaGreenDark, fontWeight = FontWeight.Bold)
              }
              if (cart.isNotEmpty()) {
                TextButton(onClick = { viewModel.clearCart() }) {
                  Text("Vider", fontSize = 12.sp, color = StatusRed)
                }
              }
            }
          }

          // Customer Selector Chip
          Surface(
            modifier = Modifier
              .fillMaxWidth()
              .clip(RoundedCornerShape(8.dp))
              .clickable { showCustomerSelectDialog = true }
              .padding(vertical = 4.dp),
            color = Color(0xFFF1F5F9)
          ) {
            Row(
              modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
              verticalAlignment = Alignment.CenterVertically,
              horizontalArrangement = Arrangement.SpaceBetween
            ) {
              Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(
                  imageVector = Icons.Default.Person,
                  contentDescription = null,
                  modifier = Modifier.size(18.dp),
                  tint = Color(0xFF64748B)
                )
                Spacer(modifier = Modifier.width(8.dp))
                Text(
                  text = selectedCustomer?.name ?: "Client Comptoir (Anonyme)",
                  fontSize = 13.sp,
                  fontWeight = FontWeight.SemiBold,
                  color = Color(0xFF0F172A)
                )
              }
              Text("Changer", fontSize = 11.sp, color = FertilaGreenDark, fontWeight = FontWeight.Bold)
            }
          }

          HorizontalDivider(modifier = Modifier.padding(vertical = 6.dp), color = NeutralBorder)

          // Cart Items List
          if (cart.isEmpty()) {
            Box(
              modifier = Modifier
                .weight(1f)
                .fillMaxWidth(),
              contentAlignment = Alignment.Center
            ) {
              Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text(
                  text = "Le panier est vide.",
                  fontSize = 14.sp,
                  color = Color(0xFF64748B),
                  fontWeight = FontWeight.Medium
                )
                Spacer(modifier = Modifier.height(8.dp))
                Button(
                  onClick = { activePosTab = 0 },
                  colors = ButtonDefaults.buttonColors(containerColor = FertilaGreenPrimary)
                ) {
                  Text("Choisir des articles")
                }
              }
            }
          } else {
            LazyColumn(
              modifier = Modifier
                .weight(1f)
                .fillMaxWidth(),
              verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
              itemsIndexed(cart) { index, item ->
                CartItemRow(
                  item = item,
                  onQuantityChange = { newQty -> viewModel.updateCartItemQuantity(index, newQty) },
                  onToggleWholesale = { viewModel.toggleWholesale(index) },
                  onRemove = { viewModel.removeFromCart(index) }
                )
              }
            }
          }

          HorizontalDivider(modifier = Modifier.padding(vertical = 6.dp), color = NeutralBorder)

          // Payment Methods Picker
          Text("Mode de règlement :", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = Color(0xFF0F172A))
          Row(
            modifier = Modifier
              .fillMaxWidth()
              .padding(vertical = 6.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
          ) {
            PaymentMethodChip(
              title = "Espèces",
              selected = paymentMethod == "CASH",
              onClick = { viewModel.setPaymentMethod("CASH") },
              modifier = Modifier.weight(1f)
            )
            PaymentMethodChip(
              title = "MoMo",
              color = MoMoYellow,
              selected = paymentMethod == "MOMO",
              onClick = { viewModel.setPaymentMethod("MOMO") },
              modifier = Modifier.weight(1f)
            )
            PaymentMethodChip(
              title = "Orange Money",
              color = OrangeMoneyColor,
              selected = paymentMethod == "ORANGE_MONEY",
              onClick = { viewModel.setPaymentMethod("ORANGE_MONEY") },
              modifier = Modifier.weight(1.2f)
            )
            PaymentMethodChip(
              title = "À Crédit",
              selected = paymentMethod == "CREDIT",
              onClick = { viewModel.setPaymentMethod("CREDIT") },
              modifier = Modifier.weight(1f)
            )
          }

          // Quick Cash Tender Suggestions (when CASH)
          if (paymentMethod == "CASH" && totalAfterDiscount > 0) {
            Row(
              modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 4.dp),
              horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
              listOf(totalAfterDiscount, 5000L, 10000L, 20000L).filter { it >= totalAfterDiscount }.distinct().take(4).forEach { tender ->
                Surface(
                  shape = RoundedCornerShape(6.dp),
                  color = if (amountTendered == tender) FertilaGreenContainer else Color(0xFFF1F5F9),
                  border = androidx.compose.foundation.BorderStroke(1.dp, if (amountTendered == tender) FertilaGreenDark else Color(0xFFCBD5E1)),
                  modifier = Modifier
                    .weight(1f)
                    .clip(RoundedCornerShape(6.dp))
                    .clickable { viewModel.setAmountTendered(tender) }
                ) {
                  Text(
                    text = "${tender / 1000}k FCFA",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = if (amountTendered == tender) FertilaGreenDark else Color(0xFF0F172A),
                    textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                    modifier = Modifier.padding(vertical = 6.dp)
                  )
                }
              }
            }

            if (changeGiven > 0) {
              Row(
                modifier = Modifier
                  .fillMaxWidth()
                  .padding(vertical = 2.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
              ) {
                Text("Monnaie à rendre :", fontSize = 12.sp, color = Color(0xFF64748B))
                Text(
                  text = Formatters.formatCurrency(changeGiven),
                  fontSize = 14.sp,
                  fontWeight = FontWeight.Black,
                  color = FertilaGreenDark
                )
              }
            }
          }

          // Cart Totals & Checkout Button
          Row(
            modifier = Modifier
              .fillMaxWidth()
              .padding(top = 4.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
          ) {
            Column {
              Text("Total à payer :", fontSize = 11.sp, color = Color(0xFF64748B))
              Text(
                text = Formatters.formatCurrency(totalAfterDiscount),
                fontSize = 20.sp,
                fontWeight = FontWeight.Black,
                fontFamily = FontFamily.Monospace,
                color = FertilaGreenDark
              )
            }

            Button(
              onClick = { viewModel.checkoutSale() },
              enabled = cart.isNotEmpty(),
              colors = ButtonDefaults.buttonColors(containerColor = FertilaGreenPrimary),
              shape = RoundedCornerShape(10.dp),
              modifier = Modifier.height(48.dp)
            ) {
              Text("Valider la vente", fontWeight = FontWeight.Bold, fontSize = 14.sp)
            }
          }
        }
      }
    }
  }

  // Customer Picker Dialog
  if (showCustomerSelectDialog) {
    AlertDialog(
      onDismissRequest = { showCustomerSelectDialog = false },
      title = { Text("Sélectionner un client", fontWeight = FontWeight.Bold) },
      text = {
        LazyColumn(verticalArrangement = Arrangement.spacedBy(6.dp)) {
          item {
            Surface(
              modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(8.dp))
                .clickable {
                  viewModel.selectCustomer(null)
                  showCustomerSelectDialog = false
                },
              color = Color(0xFFF1F5F9)
            ) {
              Text(
                text = "Client Comptoir (Anonyme)",
                fontWeight = FontWeight.Medium,
                modifier = Modifier.padding(12.dp)
              )
            }
          }
          items(customers) { c ->
            Surface(
              modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(8.dp))
                .clickable {
                  viewModel.selectCustomer(c)
                  showCustomerSelectDialog = false
                },
              color = if (c.id == selectedCustomer?.id) FertilaGreenContainer else Color.White,
              border = androidx.compose.foundation.BorderStroke(1.dp, NeutralBorder)
            ) {
              Column(modifier = Modifier.padding(10.dp)) {
                Text(text = c.name, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                Text(text = "${c.phone} • ${c.address}", fontSize = 11.sp, color = Color.Gray)
                if (c.currentDebt > 0) {
                  Text(
                    text = "Dette actuelle: ${Formatters.formatCurrency(c.currentDebt)}",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = StatusRed
                  )
                }
              }
            }
          }
        }
      },
      confirmButton = {
        TextButton(onClick = { showCustomerSelectDialog = false }) {
          Text("Fermer")
        }
      }
    )
  }

  // Barcode Dialog
  if (showBarcodeDialog) {
    BarcodeScannerDialog(
      products = products,
      onBarcodeScanned = { code ->
        searchQuery = code
        val match = products.find { it.barcode == code }
        if (match != null) {
          viewModel.addToCart(match)
          viewModel.showToast("${match.name} ajouté au panier !")
        }
      },
      onDismiss = { showBarcodeDialog = false }
    )
  }
}

@Composable
fun ProductPosCard(
  product: Product,
  onAddToCart: (isWholesale: Boolean) -> Unit
) {
  val isLowStock = product.currentStock <= product.minStockQuantity
  val isOutOfStock = product.currentStock <= 0.0

  Card(
    shape = RoundedCornerShape(10.dp),
    colors = CardDefaults.cardColors(containerColor = Color.White, contentColor = Color(0xFF0F172A)),
    border = androidx.compose.foundation.BorderStroke(
      1.dp,
      if (isLowStock) FertilaAmberAccent.copy(alpha = 0.5f) else NeutralBorder
    ),
    elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
  ) {
    Row(
      modifier = Modifier
        .fillMaxWidth()
        .padding(12.dp),
      horizontalArrangement = Arrangement.SpaceBetween,
      verticalAlignment = Alignment.CenterVertically
    ) {
      Column(modifier = Modifier.weight(1f)) {
        Text(
          text = product.name,
          fontWeight = FontWeight.Bold,
          fontSize = 14.sp,
          color = Color(0xFF0F172A)
        )
        Text(
          text = "${product.category} • Ref: ${product.sku}",
          fontSize = 11.sp,
          color = Color(0xFF64748B)
        )

        Row(
          verticalAlignment = Alignment.CenterVertically,
          modifier = Modifier.padding(top = 2.dp)
        ) {
          Text(
            text = Formatters.formatCurrency(product.sellingPrice),
            fontWeight = FontWeight.Black,
            fontSize = 14.sp,
            color = FertilaGreenDark,
            fontFamily = FontFamily.Monospace
          )
          if (product.wholesalePrice > 0) {
            Spacer(modifier = Modifier.width(8.dp))
            Text(
              text = "Gros: ${Formatters.formatCurrency(product.wholesalePrice)}",
              fontSize = 11.sp,
              color = Color(0xFF334155)
            )
          }
        }

        // Stock badge
        Text(
          text = if (isOutOfStock) "Rupture de stock !" else "Stock : ${Formatters.formatQuantity(product.currentStock, product.unit)}",
          fontSize = 11.sp,
          fontWeight = FontWeight.SemiBold,
          color = if (isOutOfStock) StatusRed else if (isLowStock) FertilaAmberAccent else FertilaGreenDark
        )
      }

      // Add to Cart Action Buttons
      Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        if (product.wholesalePrice > 0) {
          OutlinedButton(
            onClick = { onAddToCart(true) },
            shape = RoundedCornerShape(6.dp),
            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 6.dp),
            modifier = Modifier.height(36.dp)
          ) {
            Text("Gros", fontSize = 11.sp)
          }
        }

        Button(
          onClick = { onAddToCart(false) },
          shape = RoundedCornerShape(6.dp),
          colors = ButtonDefaults.buttonColors(containerColor = FertilaGreenPrimary),
          contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
          modifier = Modifier.height(36.dp)
        ) {
          Icon(imageVector = Icons.Default.Add, contentDescription = null, modifier = Modifier.size(16.dp))
          Spacer(modifier = Modifier.width(2.dp))
          Text("Ajouter", fontSize = 11.sp)
        }
      }
    }
  }
}

@Composable
fun CartItemRow(
  item: com.example.ui.viewmodel.CartItem,
  onQuantityChange: (Double) -> Unit,
  onToggleWholesale: () -> Unit,
  onRemove: () -> Unit
) {
  Surface(
    modifier = Modifier.fillMaxWidth(),
    shape = RoundedCornerShape(8.dp),
    color = Color(0xFFF8FAFC),
    border = androidx.compose.foundation.BorderStroke(1.dp, NeutralBorder)
  ) {
    Column(modifier = Modifier.padding(8.dp)) {
      Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
      ) {
        Column(modifier = Modifier.weight(1f)) {
          Text(text = item.product.name, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = Color(0xFF0F172A))
          Row(verticalAlignment = Alignment.CenterVertically) {
            Text(
              text = Formatters.formatCurrency(item.unitPrice),
              fontSize = 11.sp,
              color = Color(0xFF334155)
            )
            Spacer(modifier = Modifier.width(6.dp))
            Surface(
              modifier = Modifier
                .clip(RoundedCornerShape(4.dp))
                .clickable { onToggleWholesale() },
              color = if (item.isWholesale) FertilaAmberContainer else Color(0xFFE2E8F0)
            ) {
              Text(
                text = if (item.isWholesale) "Gros" else "Détail",
                fontSize = 9.sp,
                fontWeight = FontWeight.Bold,
                color = if (item.isWholesale) FertilaOnAmberContainer else Color(0xFF334155),
                modifier = Modifier.padding(horizontal = 4.dp, vertical = 2.dp)
              )
            }
          }
        }

        IconButton(onClick = onRemove, modifier = Modifier.size(24.dp)) {
          Icon(imageVector = Icons.Default.Delete, contentDescription = "Supprimer", tint = StatusRed, modifier = Modifier.size(16.dp))
        }
      }

      Row(
        modifier = Modifier
          .fillMaxWidth()
          .padding(top = 4.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
      ) {
        // Quantity Controls (+ / -)
        Row(
          verticalAlignment = Alignment.CenterVertically,
          horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
          Surface(
            shape = CircleShape,
            color = Color(0xFFE2E8F0),
            modifier = Modifier
              .size(24.dp)
              .clip(CircleShape)
              .clickable { onQuantityChange(item.quantity - 1.0) }
          ) {
            Box(contentAlignment = Alignment.Center) {
              Icon(imageVector = Icons.Default.Remove, contentDescription = null, tint = Color(0xFF0F172A), modifier = Modifier.size(14.dp))
            }
          }

          Text(
            text = Formatters.formatQuantity(item.quantity, item.product.unit),
            fontSize = 12.sp,
            fontWeight = FontWeight.Bold,
            color = Color(0xFF0F172A),
            modifier = Modifier.padding(horizontal = 4.dp)
          )

          Surface(
            shape = CircleShape,
            color = FertilaGreenContainer,
            modifier = Modifier
              .size(24.dp)
              .clip(CircleShape)
              .clickable { onQuantityChange(item.quantity + 1.0) }
          ) {
            Box(contentAlignment = Alignment.Center) {
              Icon(
                imageVector = Icons.Default.Add,
                contentDescription = null,
                tint = FertilaOnGreenContainer,
                modifier = Modifier.size(14.dp)
              )
            }
          }
        }

        // Line Total
        Text(
          text = Formatters.formatCurrency(item.lineTotal),
          fontWeight = FontWeight.Black,
          fontSize = 13.sp,
          fontFamily = FontFamily.Monospace,
          color = FertilaGreenDark
        )
      }
    }
  }
}

@Composable
fun PaymentMethodChip(
  title: String,
  color: Color = FertilaGreenPrimary,
  selected: Boolean,
  onClick: () -> Unit,
  modifier: Modifier = Modifier
) {
  Surface(
    shape = RoundedCornerShape(6.dp),
    color = if (selected) color else Color(0xFFF1F5F9),
    border = androidx.compose.foundation.BorderStroke(1.dp, if (selected) FertilaGreenDark else Color(0xFFCBD5E1)),
    modifier = modifier
      .clip(RoundedCornerShape(6.dp))
      .clickable { onClick() }
  ) {
    Text(
      text = title,
      fontSize = 11.sp,
      fontWeight = FontWeight.Bold,
      color = if (selected) Color.White else Color(0xFF1E293B),
      textAlign = androidx.compose.ui.text.style.TextAlign.Center,
      modifier = Modifier.padding(vertical = 7.dp)
    )
  }
}
