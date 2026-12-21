package com.example.ui.components

import android.content.Context
import android.content.Intent
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Print
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.model.Sale
import com.example.data.model.SaleItem
import com.example.data.model.StoreSettings
import com.example.ui.theme.FertilaGreenPrimary
import com.example.ui.theme.NeutralBorder
import com.example.util.Formatters

@Composable
fun ReceiptDialog(
  sale: Sale,
  items: List<SaleItem>,
  settings: StoreSettings?,
  onDismiss: () -> Unit
) {
  val context = LocalContext.current

  fun buildReceiptShareText(): String {
    val storeName = settings?.storeName ?: "FERTILA Commerce"
    val builder = StringBuilder()
    builder.append("🧾 *REÇU DE VENTE — $storeName*\n")
    builder.append("Ticket : #${sale.saleNumber}\n")
    builder.append("Date : ${Formatters.formatDate(sale.createdAt)}\n")
    builder.append("Caissier : ${sale.cashierName}\n")
    builder.append("Client : ${sale.customerName}\n")
    builder.append("--------------------------------\n")
    items.forEach { item ->
      builder.append("${item.productName}\n")
      builder.append("  ${Formatters.formatQuantity(item.quantity, item.unit)} x ${Formatters.formatCurrency(item.unitPrice)} = ${Formatters.formatCurrency(item.totalAmount)}\n")
    }
    builder.append("--------------------------------\n")
    builder.append("*TOTAL : ${Formatters.formatCurrency(sale.finalTotal)}*\n")
    if (sale.discountAmount > 0) {
      builder.append("Remise : -${Formatters.formatCurrency(sale.discountAmount)}\n")
    }
    builder.append("Payé (${sale.paymentMethod}) : ${Formatters.formatCurrency(sale.amountPaid)}\n")
    if (sale.changeGiven > 0) {
      builder.append("Monnaie rendue : ${Formatters.formatCurrency(sale.changeGiven)}\n")
    }
    if (sale.balanceDue > 0) {
      builder.append("*Reste dû (Crédit) : ${Formatters.formatCurrency(sale.balanceDue)}*\n")
    }
    builder.append("--------------------------------\n")
    builder.append(settings?.receiptFooter ?: "Merci de votre visite !")
    return builder.toString()
  }

  fun shareViaWhatsApp(text: String, ctx: Context) {
    val sendIntent = Intent().apply {
      action = Intent.ACTION_SEND
      putExtra(Intent.EXTRA_TEXT, text)
      type = "text/plain"
    }
    val shareIntent = Intent.createChooser(sendIntent, "Partager le ticket FERTILA")
    ctx.startActivity(shareIntent)
  }

  AlertDialog(
    onDismissRequest = onDismiss,
    title = {
      Row(verticalAlignment = Alignment.CenterVertically) {
        Icon(
          imageVector = Icons.Default.CheckCircle,
          contentDescription = null,
          tint = FertilaGreenPrimary,
          modifier = Modifier.size(24.dp)
        )
        Spacer(modifier = Modifier.width(8.dp))
        Text(
          text = "Vente #${sale.saleNumber}",
          fontWeight = FontWeight.Bold,
          fontSize = 18.sp
        )
      }
    },
    text = {
      Column(
        modifier = Modifier
          .fillMaxWidth()
          .verticalScroll(rememberScrollState())
      ) {
        // Receipt Paper Canvas (Thermal Look)
        Surface(
          modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, NeutralBorder, RoundedCornerShape(8.dp)),
          color = Color(0xFFFAFAFA),
          shape = RoundedCornerShape(8.dp)
        ) {
          Column(
            modifier = Modifier
              .fillMaxWidth()
              .padding(14.dp),
            horizontalAlignment = Alignment.CenterHorizontally
          ) {
            // Header
            Text(
              text = settings?.storeName ?: "FERTILA Commerce",
              fontWeight = FontWeight.Black,
              fontSize = 15.sp,
              textAlign = TextAlign.Center
            )
            Text(
              text = settings?.slogan ?: "Commerce Général",
              fontSize = 11.sp,
              color = Color.DarkGray,
              textAlign = TextAlign.Center
            )
            Text(
              text = "${settings?.city ?: "Yaoundé"} • ${settings?.phone ?: ""}",
              fontSize = 10.sp,
              color = Color.Gray,
              textAlign = TextAlign.Center
            )

            Spacer(modifier = Modifier.height(8.dp))
            HorizontalDivider(thickness = 1.dp, color = Color.LightGray)
            Spacer(modifier = Modifier.height(8.dp))

            // Metadata
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
              Text("Ticket: #${sale.saleNumber}", fontSize = 11.sp, fontWeight = FontWeight.Bold)
              Text(Formatters.formatShortDate(sale.createdAt), fontSize = 11.sp, color = Color.Gray)
            }
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
              Text("Client: ${sale.customerName}", fontSize = 11.sp)
              Text("Heure: ${Formatters.formatTime(sale.createdAt)}", fontSize = 11.sp, color = Color.Gray)
            }
            Row(modifier = Modifier.fillMaxWidth()) {
              Text("Caissier: ${sale.cashierName}", fontSize = 11.sp, color = Color.Gray)
            }

            Spacer(modifier = Modifier.height(10.dp))
            HorizontalDivider(thickness = 1.dp, color = Color.LightGray)
            Spacer(modifier = Modifier.height(8.dp))

            // Items List
            items.forEach { item ->
              Column(
                modifier = Modifier
                  .fillMaxWidth()
                  .padding(vertical = 3.dp)
              ) {
                Text(
                  text = item.productName,
                  fontSize = 12.sp,
                  fontWeight = FontWeight.Medium
                )
                Row(
                  modifier = Modifier.fillMaxWidth(),
                  horizontalArrangement = Arrangement.SpaceBetween
                ) {
                  Text(
                    text = "${Formatters.formatQuantity(item.quantity, item.unit)} x ${Formatters.formatCurrency(item.unitPrice)}",
                    fontSize = 11.sp,
                    color = Color.DarkGray
                  )
                  Text(
                    text = Formatters.formatCurrency(item.totalAmount),
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    fontFamily = FontFamily.Monospace
                  )
                }
              }
            }

            Spacer(modifier = Modifier.height(8.dp))
            HorizontalDivider(thickness = 1.dp, color = Color.LightGray)
            Spacer(modifier = Modifier.height(8.dp))

            // Financial Summary
            if (sale.discountAmount > 0) {
              Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text("Remise accordée :", fontSize = 11.sp, color = Color.Gray)
                Text("-${Formatters.formatCurrency(sale.discountAmount)}", fontSize = 11.sp, color = Color.Red)
              }
            }

            Row(
              modifier = Modifier.fillMaxWidth(),
              horizontalArrangement = Arrangement.SpaceBetween,
              verticalAlignment = Alignment.CenterVertically
            ) {
              Text("NET À PAYER :", fontWeight = FontWeight.Black, fontSize = 14.sp)
              Text(
                text = Formatters.formatCurrency(sale.finalTotal),
                fontWeight = FontWeight.Black,
                fontSize = 16.sp,
                fontFamily = FontFamily.Monospace,
                color = FertilaGreenPrimary
              )
            }

            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
              Text("Mode de règlement :", fontSize = 11.sp, color = Color.Gray)
              Text(sale.paymentMethod, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
            }

            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
              Text("Montant versé :", fontSize = 11.sp, color = Color.Gray)
              Text(Formatters.formatCurrency(sale.amountPaid), fontSize = 11.sp)
            }

            if (sale.changeGiven > 0) {
              Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text("Monnaie rendue :", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = FertilaGreenPrimary)
                Text(Formatters.formatCurrency(sale.changeGiven), fontSize = 11.sp, fontWeight = FontWeight.Bold)
              }
            }

            if (sale.balanceDue > 0) {
              Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text("Solde restant dû (Crédit) :", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color.Red)
                Text(Formatters.formatCurrency(sale.balanceDue), fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color.Red)
              }
            }

            Spacer(modifier = Modifier.height(12.dp))
            Text(
              text = settings?.receiptFooter ?: "Merci de votre visite !",
              fontSize = 9.sp,
              textAlign = TextAlign.Center,
              color = Color.Gray
            )
          }
        }
      }
    },
    confirmButton = {
      Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        OutlinedButton(
          onClick = {
            val text = buildReceiptShareText()
            shareViaWhatsApp(text, context)
          }
        ) {
          Icon(imageVector = Icons.Default.Share, contentDescription = null, modifier = Modifier.size(16.dp))
          Spacer(modifier = Modifier.width(4.dp))
          Text("Partager", fontSize = 12.sp)
        }

        Button(
          onClick = onDismiss,
          colors = ButtonDefaults.buttonColors(containerColor = FertilaGreenPrimary)
        ) {
          Text("Terminer", fontSize = 12.sp)
        }
      }
    }
  )
}
