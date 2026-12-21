package com.example.ui.screens

import android.content.Context
import android.content.Intent
import androidx.compose.foundation.background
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
import androidx.compose.material.icons.filled.Cancel
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.Receipt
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
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.model.Sale
import com.example.ui.theme.FertilaGreenContainer
import com.example.ui.theme.FertilaGreenDark
import com.example.ui.theme.FertilaGreenPrimary
import com.example.ui.theme.FertilaOnGreenContainer
import com.example.ui.theme.NeutralBorder
import com.example.ui.theme.StatusRed
import com.example.ui.viewmodel.FertilaViewModel
import com.example.util.Formatters

@Composable
fun ReportsScreen(viewModel: FertilaViewModel) {
  val sales by viewModel.sales.collectAsState()
  val currentUser by viewModel.currentUser.collectAsState()
  val context = LocalContext.current

  var saleToCancel by remember { mutableStateOf<Sale?>(null) }

  fun exportSalesCsv(ctx: Context) {
    val builder = StringBuilder()
    builder.append("Ticket,Date,Client,ModePaiement,Total,Paye,SoldeDu,Statut\n")
    sales.forEach { s ->
      builder.append("${s.saleNumber},${Formatters.formatDate(s.createdAt)},\"${s.customerName}\",${s.paymentMethod},${s.finalTotal},${s.amountPaid},${s.balanceDue},${s.status}\n")
    }
    val sendIntent = Intent().apply {
      action = Intent.ACTION_SEND
      putExtra(Intent.EXTRA_TEXT, builder.toString())
      type = "text/csv"
    }
    val shareIntent = Intent.createChooser(sendIntent, "Exporter le journal des ventes FERTILA (CSV)")
    ctx.startActivity(shareIntent)
  }

  Column(
    modifier = Modifier
      .fillMaxSize()
      .background(Color(0xFFF8FAFC))
  ) {
    // Top Bar
    Surface(
      color = Color.White,
      shadowElevation = 1.dp,
      modifier = Modifier.fillMaxWidth()
    ) {
      Row(
        modifier = Modifier
          .fillMaxWidth()
          .padding(horizontal = 16.dp, vertical = 12.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
      ) {
        Column {
          Text("Journal des Ventes", fontSize = 16.sp, fontWeight = FontWeight.Bold)
          Text("${sales.size} transactions enregistrées", fontSize = 11.sp, color = Color.Gray)
        }

        OutlinedButton(
          onClick = { exportSalesCsv(context) },
          shape = RoundedCornerShape(8.dp),
          contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp)
        ) {
          Icon(imageVector = Icons.Default.Download, contentDescription = null, modifier = Modifier.size(16.dp))
          Spacer(modifier = Modifier.width(4.dp))
          Text("Export CSV", fontSize = 11.sp)
        }
      }
    }

    if (sales.isEmpty()) {
      Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        Text("Aucune vente enregistrée.", color = Color.Gray)
      }
    } else {
      LazyColumn(
        modifier = Modifier
          .fillMaxSize()
          .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
      ) {
        items(sales) { sale ->
          SaleReportCard(
            sale = sale,
            canCancel = currentUser.role in listOf("ADMIN", "GERANT") && sale.status != "CANCELLED",
            onCancel = { saleToCancel = sale }
          )
        }
      }
    }
  }

  // Cancel Sale Confirmation Dialog
  if (saleToCancel != null) {
    val s = saleToCancel!!
    var reason by remember { mutableStateOf("Erreur de saisie au comptoir") }

    AlertDialog(
      onDismissRequest = { saleToCancel = null },
      title = { Text("Annuler la vente #${s.saleNumber}", fontWeight = FontWeight.Bold, color = StatusRed) },
      text = {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
          Text("Attention : Cette action va rétablir les stocks des articles vendus et annuler les mouvements financiers.", fontSize = 12.sp)

          OutlinedTextField(
            value = reason,
            onValueChange = { reason = it },
            label = { Text("Motif obligatoire de l'annulation") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
          )
        }
      },
      confirmButton = {
        Button(
          onClick = {
            if (reason.isNotBlank()) {
              viewModel.cancelSale(s, reason)
              saleToCancel = null
            }
          },
          colors = ButtonDefaults.buttonColors(containerColor = StatusRed)
        ) {
          Text("Confirmer l'annulation")
        }
      },
      dismissButton = {
        TextButton(onClick = { saleToCancel = null }) {
          Text("Retour")
        }
      }
    )
  }
}

@Composable
fun SaleReportCard(
  sale: Sale,
  canCancel: Boolean,
  onCancel: () -> Unit
) {
  val isCancelled = sale.status == "CANCELLED"

  Card(
    shape = RoundedCornerShape(10.dp),
    colors = CardDefaults.cardColors(containerColor = if (isCancelled) Color(0xFFF1F5F9) else Color.White, contentColor = Color(0xFF0F172A)),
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
          Row(verticalAlignment = Alignment.CenterVertically) {
            Text(
              text = "#${sale.saleNumber}",
              fontWeight = FontWeight.Bold,
              fontSize = 13.sp,
              fontFamily = FontFamily.Monospace,
              color = Color(0xFF0F172A)
            )
            Spacer(modifier = Modifier.width(6.dp))
            Surface(
              shape = RoundedCornerShape(4.dp),
              color = if (isCancelled) Color(0xFFFEE2E2) else FertilaGreenContainer
            ) {
              Text(
                text = if (isCancelled) "ANNULÉE" else "VALIDÉE",
                fontSize = 9.sp,
                fontWeight = FontWeight.Bold,
                color = if (isCancelled) StatusRed else FertilaOnGreenContainer,
                modifier = Modifier.padding(horizontal = 4.dp, vertical = 2.dp)
              )
            }
          }
          Text(
            text = "Client: ${sale.customerName} • Caissier: ${sale.cashierName}",
            fontSize = 11.sp,
            color = Color.Gray
          )
          Text(
            text = Formatters.formatDate(sale.createdAt),
            fontSize = 10.sp,
            color = Color.DarkGray
          )
          if (sale.cancelReason != null) {
            Text(
              text = "Motif annulation: ${sale.cancelReason}",
              fontSize = 10.sp,
              color = StatusRed,
              fontWeight = FontWeight.Medium
            )
          }
        }

        if (canCancel) {
          IconButton(onClick = onCancel, modifier = Modifier.size(28.dp)) {
            Icon(imageVector = Icons.Default.Cancel, contentDescription = "Annuler", tint = StatusRed, modifier = Modifier.size(18.dp))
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
        Text(
          text = "Paiement: ${sale.paymentMethod}",
          fontSize = 11.sp,
          color = Color.DarkGray
        )

        Text(
          text = Formatters.formatCurrency(sale.finalTotal),
          fontWeight = FontWeight.Black,
          fontSize = 14.sp,
          fontFamily = FontFamily.Monospace,
          color = if (isCancelled) Color.Gray else FertilaGreenDark
        )
      }
    }
  }
}
