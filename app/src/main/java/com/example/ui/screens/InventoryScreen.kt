package com.example.ui.screens

import androidx.compose.foundation.background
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
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Archive
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.Inventory
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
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
import com.example.data.model.Product
import com.example.data.model.StockMovement
import com.example.ui.theme.FertilaAmberAccent
import com.example.ui.theme.FertilaAmberContainer
import com.example.ui.theme.FertilaGreenContainer
import com.example.ui.theme.FertilaGreenDark
import com.example.ui.theme.FertilaGreenPrimary
import com.example.ui.theme.FertilaOnAmberContainer
import com.example.ui.theme.FertilaOnGreenContainer
import com.example.ui.theme.NeutralBorder
import com.example.ui.theme.StatusRed
import com.example.ui.viewmodel.FertilaViewModel
import com.example.util.Formatters

@Composable
fun InventoryScreen(viewModel: FertilaViewModel) {
  val products by viewModel.products.collectAsState()
  val lowStockProducts by viewModel.lowStockProducts.collectAsState()
  val stockMovements by viewModel.stockMovements.collectAsState()
  val kpis by viewModel.dashboardKpis.collectAsState()

  var selectedTab by remember { mutableIntStateOf(0) } // 0: Tous les produits, 1: Alertes stock, 2: Mouvements
  var showAddProductDialog by remember { mutableStateOf(false) }
  var productToAdjust by remember { mutableStateOf<Product?>(null) }
  var productToEdit by remember { mutableStateOf<Product?>(null) }

  Column(
    modifier = Modifier
      .fillMaxSize()
      .background(Color(0xFFF8FAFC))
  ) {
    // Top Stock Valuation Bar
    Surface(
      color = Color.White,
      shadowElevation = 1.dp,
      modifier = Modifier.fillMaxWidth()
    ) {
      Row(
        modifier = Modifier
          .fillMaxWidth()
          .padding(horizontal = 14.dp, vertical = 10.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
      ) {
        Row(
          modifier = Modifier.weight(1f),
          horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
          Column {
            Text("Coût stock", fontSize = 10.sp, color = Color(0xFF64748B))
            Text(
              text = Formatters.formatCurrency(kpis.totalStockValueAtCost),
              fontSize = 13.sp,
              fontWeight = FontWeight.Bold,
              color = FertilaGreenDark,
              fontFamily = FontFamily.Monospace
            )
          }

          Column {
            Text("Valeur vente", fontSize = 10.sp, color = Color(0xFF64748B))
            Text(
              text = Formatters.formatCurrency(kpis.totalStockValueAtSale),
              fontSize = 13.sp,
              fontWeight = FontWeight.Bold,
              color = FertilaGreenPrimary,
              fontFamily = FontFamily.Monospace
            )
          }
        }

        Button(
          onClick = { showAddProductDialog = true },
          colors = ButtonDefaults.buttonColors(containerColor = FertilaGreenPrimary),
          shape = RoundedCornerShape(8.dp),
          contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
          modifier = Modifier.height(36.dp)
        ) {
          Icon(imageVector = Icons.Default.Add, contentDescription = null, modifier = Modifier.size(16.dp))
          Spacer(modifier = Modifier.width(4.dp))
          Text("Nouveau", fontSize = 12.sp, maxLines = 1)
        }
      }
    }

    // Tabs: Tous les produits, Alertes, Mouvements
    TabRow(
      selectedTabIndex = selectedTab,
      containerColor = Color.White,
      contentColor = FertilaGreenPrimary
    ) {
      Tab(
        selected = selectedTab == 0,
        onClick = { selectedTab = 0 },
        text = { Text("Catalogue (${products.size})", fontSize = 12.sp, fontWeight = FontWeight.SemiBold) }
      )
      Tab(
        selected = selectedTab == 1,
        onClick = { selectedTab = 1 },
        text = {
          Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Alertes (${lowStockProducts.size})", fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
            if (lowStockProducts.isNotEmpty()) {
              Spacer(modifier = Modifier.width(4.dp))
              Surface(
                shape = RoundedCornerShape(10.dp),
                color = FertilaAmberAccent,
                modifier = Modifier.padding(2.dp)
              ) {
                Text(
                  text = "${lowStockProducts.size}",
                  fontSize = 10.sp,
                  color = Color.White,
                  fontWeight = FontWeight.Bold,
                  modifier = Modifier.padding(horizontal = 4.dp, vertical = 1.dp)
                )
              }
            }
          }
        }
      )
      Tab(
        selected = selectedTab == 2,
        onClick = { selectedTab = 2 },
        text = { Text("Historique (${stockMovements.size})", fontSize = 12.sp, fontWeight = FontWeight.SemiBold) }
      )
    }

    // Tab Contents
    Box(
      modifier = Modifier
        .fillMaxSize()
        .padding(12.dp)
    ) {
      when (selectedTab) {
        0 -> {
          // All Products
          LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(products) { product ->
              ProductInventoryCard(
                product = product,
                onEdit = { productToEdit = product },
                onAdjustStock = { productToAdjust = product },
                onArchive = { viewModel.archiveProduct(product.id) }
              )
            }
          }
        }
        1 -> {
          // Low Stock Alerts
          if (lowStockProducts.isEmpty()) {
            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
              Text("Aucun produit en rupture ou stock bas. Tout est approvisionné !")
            }
          } else {
            LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
              items(lowStockProducts) { product ->
                ProductInventoryCard(
                  product = product,
                  onEdit = { productToEdit = product },
                  onAdjustStock = { productToAdjust = product },
                  onArchive = { viewModel.archiveProduct(product.id) }
                )
              }
            }
          }
        }
        2 -> {
          // Stock Movements History
          LazyColumn(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            items(stockMovements) { mov ->
              StockMovementRow(movement = mov)
            }
          }
        }
      }
    }
  }

  // Add / Edit Product Dialog
  if (showAddProductDialog || productToEdit != null) {
    val editing = productToEdit
    var name by remember { mutableStateOf(editing?.name ?: "") }
    var barcode by remember { mutableStateOf(editing?.barcode ?: "") }
    var sku by remember { mutableStateOf(editing?.sku ?: "") }
    var category by remember { mutableStateOf(editing?.category ?: "Alimentation") }
    var unit by remember { mutableStateOf(editing?.unit ?: "pièce") }
    var purchasePrice by remember { mutableStateOf((editing?.purchasePrice ?: 0L).toString()) }
    var sellingPrice by remember { mutableStateOf((editing?.sellingPrice ?: 0L).toString()) }
    var wholesalePrice by remember { mutableStateOf((editing?.wholesalePrice ?: 0L).toString()) }
    var minStock by remember { mutableStateOf((editing?.minStockQuantity ?: 5.0).toString()) }
    var initialStock by remember { mutableStateOf((editing?.currentStock ?: 0.0).toString()) }

    AlertDialog(
      onDismissRequest = {
        showAddProductDialog = false
        productToEdit = null
      },
      title = { Text(if (editing != null) "Modifier le produit" else "Créer un produit", fontWeight = FontWeight.Bold) },
      text = {
        Column(
          modifier = Modifier.fillMaxWidth(),
          verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
          OutlinedTextField(
            value = name,
            onValueChange = { name = it },
            label = { Text("Nom de l'article") },
            placeholder = { Text("ex: Huile Mayor 1L") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
          )

          Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(
              value = barcode,
              onValueChange = { barcode = it },
              label = { Text("Code-barres") },
              placeholder = { Text("ex: 615...") },
              singleLine = true,
              modifier = Modifier.weight(1f)
            )
            OutlinedTextField(
              value = category,
              onValueChange = { category = it },
              label = { Text("Catégorie") },
              placeholder = { Text("Alimentation") },
              singleLine = true,
              modifier = Modifier.weight(1f)
            )
          }

          Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(
              value = purchasePrice,
              onValueChange = { purchasePrice = it },
              label = { Text("Prix d'achat (PA)") },
              placeholder = { Text("1000") },
              singleLine = true,
              modifier = Modifier.weight(1f)
            )
            OutlinedTextField(
              value = sellingPrice,
              onValueChange = { sellingPrice = it },
              label = { Text("Prix de vente (PV)") },
              placeholder = { Text("1300") },
              singleLine = true,
              modifier = Modifier.weight(1f)
            )
          }

          Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(
              value = wholesalePrice,
              onValueChange = { wholesalePrice = it },
              label = { Text("Prix de gros") },
              placeholder = { Text("1200") },
              singleLine = true,
              modifier = Modifier.weight(1f)
            )
            OutlinedTextField(
              value = unit,
              onValueChange = { unit = it },
              label = { Text("Unité") },
              placeholder = { Text("pièce/sac/kg") },
              singleLine = true,
              modifier = Modifier.weight(1f)
            )
          }

          Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(
              value = minStock,
              onValueChange = { minStock = it },
              label = { Text("Stock min (Alerte)") },
              singleLine = true,
              modifier = Modifier.weight(1f)
            )
            if (editing == null) {
              OutlinedTextField(
                value = initialStock,
                onValueChange = { initialStock = it },
                label = { Text("Stock initial") },
                singleLine = true,
                modifier = Modifier.weight(1f)
              )
            }
          }
        }
      },
      confirmButton = {
        Button(
          onClick = {
            if (name.isNotBlank()) {
              viewModel.saveProduct(
                id = editing?.id,
                name = name,
                barcode = barcode,
                sku = sku,
                category = category,
                unit = unit,
                purchasePrice = purchasePrice.toLongOrNull() ?: 0L,
                sellingPrice = sellingPrice.toLongOrNull() ?: 0L,
                wholesalePrice = wholesalePrice.toLongOrNull() ?: 0L,
                minStock = minStock.toDoubleOrNull() ?: 5.0,
                initialStock = initialStock.toDoubleOrNull() ?: 0.0
              )
              showAddProductDialog = false
              productToEdit = null
            }
          },
          colors = ButtonDefaults.buttonColors(containerColor = FertilaGreenPrimary)
        ) {
          Text("Enregistrer")
        }
      },
      dismissButton = {
        TextButton(onClick = {
          showAddProductDialog = false
          productToEdit = null
        }) {
          Text("Annuler")
        }
      }
    )
  }

  // Adjust Stock Dialog
  if (productToAdjust != null) {
    val prod = productToAdjust!!
    var newQtyStr by remember { mutableStateOf(prod.currentStock.toString()) }
    var adjustType by remember { mutableStateOf("ADJUSTMENT_ADD") }
    var reason by remember { mutableStateOf("Comptage inventaire physique") }

    AlertDialog(
      onDismissRequest = { productToAdjust = null },
      title = { Text("Ajuster le stock : ${prod.name}", fontWeight = FontWeight.Bold, fontSize = 15.sp) },
      text = {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
          Text("Stock actuel enregistré : ${Formatters.formatQuantity(prod.currentStock, prod.unit)}", fontSize = 13.sp)

          OutlinedTextField(
            value = newQtyStr,
            onValueChange = { newQtyStr = it },
            label = { Text("Nouvelle quantité constatée") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
          )

          OutlinedTextField(
            value = reason,
            onValueChange = { reason = it },
            label = { Text("Motif de l'ajustement") },
            placeholder = { Text("ex: Inventaire, Casse, Achat sans facture") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
          )
        }
      },
      confirmButton = {
        Button(
          onClick = {
            val qty = newQtyStr.toDoubleOrNull()
            if (qty != null) {
              viewModel.adjustStock(
                productId = prod.id,
                newQuantity = qty,
                type = adjustType,
                reason = reason
              )
              productToAdjust = null
            }
          },
          colors = ButtonDefaults.buttonColors(containerColor = FertilaGreenPrimary)
        ) {
          Text("Valider ajustement")
        }
      },
      dismissButton = {
        TextButton(onClick = { productToAdjust = null }) {
          Text("Annuler")
        }
      }
    )
  }
}

@Composable
fun ProductInventoryCard(
  product: Product,
  onEdit: () -> Unit,
  onAdjustStock: () -> Unit,
  onArchive: () -> Unit
) {
  val isLowStock = product.currentStock <= product.minStockQuantity
  val isOutOfStock = product.currentStock <= 0.0

  Card(
    shape = RoundedCornerShape(10.dp),
    colors = CardDefaults.cardColors(containerColor = Color.White, contentColor = Color(0xFF0F172A)),
    border = androidx.compose.foundation.BorderStroke(1.dp, NeutralBorder),
    elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
  ) {
    Column(modifier = Modifier.padding(12.dp)) {
      Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.Top
      ) {
        Column(modifier = Modifier.weight(1f)) {
          Text(text = product.name, fontWeight = FontWeight.Bold, fontSize = 14.sp, color = Color(0xFF0F172A))
          Text(
            text = "${product.category} • Ref: ${product.sku} ${if (product.barcode.isNotBlank()) "• Code: " + product.barcode else ""}",
            fontSize = 11.sp,
            color = Color(0xFF64748B)
          )
        }

        // Action Buttons
        Row {
          IconButton(onClick = onEdit, modifier = Modifier.size(30.dp)) {
            Icon(imageVector = Icons.Default.Edit, contentDescription = "Modifier", tint = FertilaGreenPrimary, modifier = Modifier.size(16.dp))
          }
          IconButton(onClick = onArchive, modifier = Modifier.size(30.dp)) {
            Icon(imageVector = Icons.Default.Archive, contentDescription = "Archiver", tint = Color.Gray, modifier = Modifier.size(16.dp))
          }
        }
      }

      Spacer(modifier = Modifier.height(6.dp))
      HorizontalDivider(color = NeutralBorder)
      Spacer(modifier = Modifier.height(6.dp))

      Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
      ) {
        Column {
          Text(
            text = "PV: ${Formatters.formatCurrency(product.sellingPrice)} (PA: ${Formatters.formatCurrency(product.purchasePrice)})",
            fontSize = 12.sp,
            fontWeight = FontWeight.SemiBold,
            color = Color(0xFF0F172A)
          )
          if (product.wholesalePrice > 0) {
            Text(
              text = "Prix de gros: ${Formatters.formatCurrency(product.wholesalePrice)}",
              fontSize = 11.sp,
              color = Color(0xFF334155)
            )
          }
        }

        Row(verticalAlignment = Alignment.CenterVertically) {
          Surface(
            shape = RoundedCornerShape(6.dp),
            color = if (isOutOfStock) Color(0xFFFEE2E2) else if (isLowStock) FertilaAmberContainer else FertilaGreenContainer
          ) {
            Text(
              text = "Stock : ${Formatters.formatQuantity(product.currentStock, product.unit)}",
              fontSize = 12.sp,
              fontWeight = FontWeight.Bold,
              color = if (isOutOfStock) StatusRed else if (isLowStock) FertilaOnAmberContainer else FertilaOnGreenContainer,
              modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
            )
          }

          Spacer(modifier = Modifier.width(6.dp))

          OutlinedButton(
            onClick = onAdjustStock,
            shape = RoundedCornerShape(6.dp),
            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp),
            modifier = Modifier.height(32.dp)
          ) {
            Text("Ajuster", fontSize = 11.sp)
          }
        }
      }
    }
  }
}

@Composable
fun StockMovementRow(movement: StockMovement) {
  Surface(
    modifier = Modifier.fillMaxWidth(),
    shape = RoundedCornerShape(8.dp),
    color = Color.White,
    border = androidx.compose.foundation.BorderStroke(1.dp, NeutralBorder)
  ) {
    Row(
      modifier = Modifier
        .fillMaxWidth()
        .padding(10.dp),
      horizontalArrangement = Arrangement.SpaceBetween,
      verticalAlignment = Alignment.CenterVertically
    ) {
      Column {
        Text(text = movement.productName, fontWeight = FontWeight.Bold, fontSize = 13.sp)
        Text(
          text = "${Formatters.formatDate(movement.createdAt)} • Par: ${movement.userName}",
          fontSize = 11.sp,
          color = Color.Gray
        )
        if (movement.reason.isNotBlank()) {
          Text(text = "Motif: ${movement.reason}", fontSize = 11.sp, color = Color.DarkGray)
        }
      }

      Column(horizontalAlignment = Alignment.End) {
        val isAddition = movement.type in listOf("PURCHASE", "ADJUSTMENT_ADD", "CANCEL_SALE")
        Text(
          text = "${if (isAddition) "+" else "-"}${movement.quantity}",
          fontWeight = FontWeight.Black,
          fontSize = 14.sp,
          color = if (isAddition) FertilaGreenPrimary else StatusRed
        )
        Text(
          text = "${movement.previousStock} → ${movement.newStock}",
          fontSize = 10.sp,
          color = Color.Gray
        )
      }
    }
  }
}
