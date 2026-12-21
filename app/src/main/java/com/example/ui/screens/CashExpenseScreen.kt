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
import androidx.compose.material.icons.filled.LockClock
import androidx.compose.material.icons.filled.ReceiptLong
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.model.CashClosing
import com.example.data.model.Expense
import com.example.ui.theme.FertilaGreenContainer
import com.example.ui.theme.FertilaGreenDark
import com.example.ui.theme.FertilaGreenPrimary
import com.example.ui.theme.FertilaOnGreenContainer
import com.example.ui.theme.NeutralBorder
import com.example.ui.theme.StatusRed
import com.example.ui.viewmodel.FertilaViewModel
import com.example.util.Formatters

@Composable
fun CashExpenseScreen(viewModel: FertilaViewModel) {
  val expenses by viewModel.expenses.collectAsState()
  val closings by viewModel.cashClosings.collectAsState()
  val kpis by viewModel.dashboardKpis.collectAsState()

  var selectedTab by remember { mutableIntStateOf(0) } // 0: Dépenses, 1: Clôtures de caisse
  var showNewExpenseDialog by remember { mutableStateOf(false) }
  var showClosingDialog by remember { mutableStateOf(false) }

  Column(
    modifier = Modifier
      .fillMaxSize()
      .background(Color(0xFFF8FAFC))
  ) {
    // Top Treasury Summary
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
          Text("Espèces estimées en caisse :", fontSize = 11.sp, color = Color.Gray)
          Text(
            text = Formatters.formatCurrency(kpis.cashInRegisterEstimate),
            fontSize = 16.sp,
            fontWeight = FontWeight.Black,
            color = FertilaGreenDark,
            fontFamily = FontFamily.Monospace
          )
        }

        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
          Button(
            onClick = { showNewExpenseDialog = true },
            colors = ButtonDefaults.buttonColors(containerColor = FertilaGreenPrimary),
            shape = RoundedCornerShape(8.dp),
            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 6.dp)
          ) {
            Icon(imageVector = Icons.Default.Add, contentDescription = null, modifier = Modifier.size(16.dp))
            Spacer(modifier = Modifier.width(2.dp))
            Text("Dépense", fontSize = 11.sp)
          }

          Button(
            onClick = { showClosingDialog = true },
            colors = ButtonDefaults.buttonColors(containerColor = FertilaGreenDark),
            shape = RoundedCornerShape(8.dp),
            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 6.dp)
          ) {
            Icon(imageVector = Icons.Default.LockClock, contentDescription = null, modifier = Modifier.size(16.dp))
            Spacer(modifier = Modifier.width(2.dp))
            Text("Clôturer", fontSize = 11.sp)
          }
        }
      }
    }

    TabRow(
      selectedTabIndex = selectedTab,
      containerColor = Color.White,
      contentColor = FertilaGreenPrimary
    ) {
      Tab(
        selected = selectedTab == 0,
        onClick = { selectedTab = 0 },
        text = { Text("Journal des dépenses (${expenses.size})", fontSize = 12.sp, fontWeight = FontWeight.SemiBold) }
      )
      Tab(
        selected = selectedTab == 1,
        onClick = { selectedTab = 1 },
        text = { Text("Historique clôtures Z (${closings.size})", fontSize = 12.sp, fontWeight = FontWeight.SemiBold) }
      )
    }

    // Contents
    if (selectedTab == 0) {
      if (expenses.isEmpty()) {
        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
          Text("Aucune dépense enregistrée.", color = Color.Gray, fontSize = 13.sp)
        }
      } else {
        LazyColumn(
          modifier = Modifier
            .fillMaxSize()
            .padding(12.dp),
          verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
          items(expenses) { expense ->
            ExpenseCard(expense = expense)
          }
        }
      }
    } else {
      if (closings.isEmpty()) {
        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
          Text("Aucune clôture de caisse enregistrée.", color = Color.Gray, fontSize = 13.sp)
        }
      } else {
        LazyColumn(
          modifier = Modifier
            .fillMaxSize()
            .padding(12.dp),
          verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
          items(closings) { closing ->
            CashClosingCard(closing = closing)
          }
        }
      }
    }
  }

  // New Expense Dialog
  if (showNewExpenseDialog) {
    val categories = listOf("TRANSPORT", "LOYER", "ELECTRICITE_EAU", "SALAIRE", "RATION", "EMBALLAGE", "DIVERS")
    var category by remember { mutableStateOf(categories[0]) }
    var description by remember { mutableStateOf("") }
    var amountStr by remember { mutableStateOf("") }
    var method by remember { mutableStateOf("CASH") }

    AlertDialog(
      onDismissRequest = { showNewExpenseDialog = false },
      title = { Text("Enregistrer une dépense", fontWeight = FontWeight.Bold) },
      text = {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
          Text("Catégorie de charge :", fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
          Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(4.dp)
          ) {
            categories.take(4).forEach { cat ->
              Surface(
                shape = RoundedCornerShape(4.dp),
                color = if (category == cat) FertilaGreenContainer else Color(0xFFF1F5F9),
                modifier = Modifier
                  .weight(1f)
                  .clickable { category = cat }
              ) {
                Text(
                  text = cat.take(5),
                  fontSize = 10.sp,
                  fontWeight = FontWeight.Bold,
                  color = if (category == cat) FertilaOnGreenContainer else Color.DarkGray,
                  textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                  modifier = Modifier.padding(vertical = 6.dp)
                )
              }
            }
          }

          OutlinedTextField(
            value = description,
            onValueChange = { description = it },
            label = { Text("Description / Motif") },
            placeholder = { Text("ex: Facture Eneo ou Taxi marchandise") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
          )

          OutlinedTextField(
            value = amountStr,
            onValueChange = { amountStr = it },
            label = { Text("Montant dépensé (FCFA)") },
            placeholder = { Text("ex: 5000") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
          )

          Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
          ) {
            listOf("CASH" to "Espèces", "MOMO" to "MoMo", "ORANGE_MONEY" to "OM").forEach { (m, label) ->
              Surface(
                shape = RoundedCornerShape(6.dp),
                color = if (method == m) FertilaGreenContainer else Color(0xFFF1F5F9),
                modifier = Modifier
                  .weight(1f)
                  .clickable { method = m }
              ) {
                Text(
                  text = label,
                  fontSize = 11.sp,
                  fontWeight = FontWeight.Bold,
                  color = if (method == m) FertilaOnGreenContainer else Color.DarkGray,
                  textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                  modifier = Modifier.padding(vertical = 6.dp)
                )
              }
            }
          }
        }
      },
      confirmButton = {
        Button(
          onClick = {
            val amount = amountStr.toLongOrNull() ?: 0L
            if (amount > 0 && description.isNotBlank()) {
              viewModel.addExpense(category, description, amount, method)
              showNewExpenseDialog = false
            }
          },
          colors = ButtonDefaults.buttonColors(containerColor = FertilaGreenPrimary)
        ) {
          Text("Valider la dépense")
        }
      },
      dismissButton = {
        TextButton(onClick = { showNewExpenseDialog = false }) {
          Text("Annuler")
        }
      }
    )
  }

  // Daily Cash Closing Dialog (Z de caisse)
  if (showClosingDialog) {
    var openingCashStr by remember { mutableStateOf("25000") }
    val estimatedSalesCash = kpis.cashInRegisterEstimate
    var countedCashStr by remember { mutableStateOf((25000L + estimatedSalesCash).toString()) }
    var note by remember { mutableStateOf("Clôture journalière normale") }

    val openingCash = openingCashStr.toLongOrNull() ?: 0L
    val countedCash = countedCashStr.toLongOrNull() ?: 0L
    val theoreticalCash = openingCash + estimatedSalesCash
    val discrepancy = countedCash - theoreticalCash

    AlertDialog(
      onDismissRequest = { showClosingDialog = false },
      title = { Text("Clôture journalière de caisse (Z)", fontWeight = FontWeight.Bold) },
      text = {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
          OutlinedTextField(
            value = openingCashStr,
            onValueChange = { openingCashStr = it },
            label = { Text("Fond de caisse à l'ouverture (FCFA)") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
          )

          Surface(
            color = Color(0xFFF1F5F9),
            shape = RoundedCornerShape(8.dp),
            modifier = Modifier.fillMaxWidth()
          ) {
            Column(modifier = Modifier.padding(10.dp)) {
              Text(text = "Solde théorique calculé : ${Formatters.formatCurrency(theoreticalCash)}", fontWeight = FontWeight.SemiBold, fontSize = 12.sp)
              Text(text = "(Fond de caisse + Ventes espèces - Dépenses)", fontSize = 10.sp, color = Color.Gray)
            }
          }

          OutlinedTextField(
            value = countedCashStr,
            onValueChange = { countedCashStr = it },
            label = { Text("Espèces réellement comptées (billets + pièces)") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
          )

          Surface(
            color = if (discrepancy == 0L) FertilaGreenContainer else if (discrepancy > 0) Color(0xFFDCFCE7) else Color(0xFFFEE2E2),
            shape = RoundedCornerShape(8.dp),
            modifier = Modifier.fillMaxWidth()
          ) {
            Row(
              modifier = Modifier.padding(10.dp),
              horizontalArrangement = Arrangement.SpaceBetween,
              verticalAlignment = Alignment.CenterVertically
            ) {
              Text(
                text = if (discrepancy == 0L) "Caisse conforme (Écart: 0)" else if (discrepancy > 0) "Excédent de caisse :" else "Manquant de caisse :",
                fontWeight = FontWeight.Bold,
                fontSize = 12.sp
              )
              Text(
                text = "${if (discrepancy > 0) "+" else ""}${Formatters.formatCurrency(discrepancy)}",
                fontWeight = FontWeight.Black,
                fontFamily = FontFamily.Monospace,
                fontSize = 13.sp,
                color = if (discrepancy >= 0) FertilaGreenDark else StatusRed
              )
            }
          }

          OutlinedTextField(
            value = note,
            onValueChange = { note = it },
            label = { Text("Observation / Note") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
          )
        }
      },
      confirmButton = {
        Button(
          onClick = {
            viewModel.performCashClosing(openingCash, countedCash, note)
            showClosingDialog = false
          },
          colors = ButtonDefaults.buttonColors(containerColor = FertilaGreenDark)
        ) {
          Text("Valider la clôture")
        }
      },
      dismissButton = {
        TextButton(onClick = { showClosingDialog = false }) {
          Text("Annuler")
        }
      }
    )
  }
}

@Composable
fun ExpenseCard(expense: Expense) {
  Card(
    shape = RoundedCornerShape(10.dp),
    colors = CardDefaults.cardColors(containerColor = Color.White, contentColor = Color(0xFF0F172A)),
    border = androidx.compose.foundation.BorderStroke(1.dp, NeutralBorder),
    elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
  ) {
    Row(
      modifier = Modifier
        .fillMaxWidth()
        .padding(12.dp),
      horizontalArrangement = Arrangement.SpaceBetween,
      verticalAlignment = Alignment.CenterVertically
    ) {
      Column {
        Text(text = expense.description, fontWeight = FontWeight.Bold, fontSize = 13.sp, color = Color(0xFF0F172A))
        Text(
          text = "${expense.category} • ${Formatters.formatDate(expense.createdAt)} • Par: ${expense.cashierName}",
          fontSize = 11.sp,
          color = Color(0xFF64748B)
        )
      }

      Text(
        text = "-${Formatters.formatCurrency(expense.amount)}",
        fontWeight = FontWeight.Black,
        fontSize = 14.sp,
        fontFamily = FontFamily.Monospace,
        color = StatusRed
      )
    }
  }
}

@Composable
fun CashClosingCard(closing: CashClosing) {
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
        verticalAlignment = Alignment.CenterVertically
      ) {
        Column {
          Text(text = "Clôture de caisse Z", fontWeight = FontWeight.Bold, fontSize = 13.sp)
          Text(text = Formatters.formatDate(closing.createdAt), fontSize = 11.sp, color = Color.Gray)
        }

        Surface(
          shape = RoundedCornerShape(6.dp),
          color = if (closing.discrepancy == 0L) FertilaGreenContainer else Color(0xFFFEE2E2)
        ) {
          Text(
            text = if (closing.discrepancy == 0L) "Écart 0 FCFA" else "Écart: ${Formatters.formatCurrency(closing.discrepancy)}",
            fontSize = 11.sp,
            fontWeight = FontWeight.Bold,
            color = if (closing.discrepancy == 0L) FertilaOnGreenContainer else StatusRed,
            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
          )
        }
      }

      Spacer(modifier = Modifier.height(6.dp))
      HorizontalDivider(color = NeutralBorder)
      Spacer(modifier = Modifier.height(6.dp))

      Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text("Fond d'ouverture :", fontSize = 11.sp, color = Color.Gray)
        Text(Formatters.formatCurrency(closing.openingCash), fontSize = 11.sp)
      }
      Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text("Théorique calculé :", fontSize = 11.sp, color = Color.Gray)
        Text(Formatters.formatCurrency(closing.theoreticalCash), fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
      }
      Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text("Compté en caisse :", fontSize = 11.sp, fontWeight = FontWeight.Bold)
        Text(Formatters.formatCurrency(closing.actualCashCounted), fontSize = 12.sp, fontWeight = FontWeight.Bold)
      }
    }
  }
}
