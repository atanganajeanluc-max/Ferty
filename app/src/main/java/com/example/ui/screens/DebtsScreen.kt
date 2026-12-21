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
import androidx.compose.material.icons.filled.AttachMoney
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Phone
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
import com.example.data.model.Customer
import com.example.ui.theme.FertilaGreenContainer
import com.example.ui.theme.FertilaGreenPrimary
import com.example.ui.theme.FertilaOnGreenContainer
import com.example.ui.theme.NeutralBorder
import com.example.ui.theme.StatusRed
import com.example.ui.viewmodel.FertilaViewModel
import com.example.util.Formatters

@Composable
fun DebtsScreen(viewModel: FertilaViewModel) {
  val customers by viewModel.customers.collectAsState()
  val indebtedCustomers by viewModel.indebtedCustomers.collectAsState()
  val kpis by viewModel.dashboardKpis.collectAsState()

  var selectedTab by remember { mutableIntStateOf(0) } // 0: Clients endettés, 1: Tous les clients
  var showNewCustomerDialog by remember { mutableStateOf(false) }
  var customerForPayment by remember { mutableStateOf<Customer?>(null) }

  Column(
    modifier = Modifier
      .fillMaxSize()
      .background(Color(0xFFF8FAFC))
  ) {
    // Total Debt Banner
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
          Text("Total créances clients (dettes dues) :", fontSize = 11.sp, color = Color.Gray)
          Text(
            text = Formatters.formatCurrency(kpis.totalCustomerCreditOwed),
            fontSize = 18.sp,
            fontWeight = FontWeight.Black,
            color = StatusRed,
            fontFamily = FontFamily.Monospace
          )
        }

        Button(
          onClick = { showNewCustomerDialog = true },
          colors = ButtonDefaults.buttonColors(containerColor = FertilaGreenPrimary),
          shape = RoundedCornerShape(8.dp),
          contentPadding = PaddingValues(horizontal = 10.dp, vertical = 8.dp)
        ) {
          Icon(imageVector = Icons.Default.Add, contentDescription = null, modifier = Modifier.size(16.dp))
          Spacer(modifier = Modifier.width(4.dp))
          Text("Nouveau client", fontSize = 12.sp)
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
        text = {
          Text(
            "Crédits en cours (${indebtedCustomers.size})",
            fontSize = 12.sp,
            fontWeight = FontWeight.SemiBold
          )
        }
      )
      Tab(
        selected = selectedTab == 1,
        onClick = { selectedTab = 1 },
        text = {
          Text(
            "Fiches clients (${customers.size})",
            fontSize = 12.sp,
            fontWeight = FontWeight.SemiBold
          )
        }
      )
    }

    // List of Customers
    val listToDisplay = if (selectedTab == 0) indebtedCustomers else customers

    if (listToDisplay.isEmpty()) {
      Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        Text(
          text = if (selectedTab == 0) "Aucune dette client en attente ! Toutes les créances sont soldées." else "Aucun client enregistré.",
          color = Color.Gray,
          fontSize = 13.sp
        )
      }
    } else {
      LazyColumn(
        modifier = Modifier
          .fillMaxSize()
          .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
      ) {
        items(listToDisplay) { customer ->
          CustomerCard(
            customer = customer,
            onRecordPayment = { customerForPayment = customer }
          )
        }
      }
    }
  }

  // Record Payment Dialog
  if (customerForPayment != null) {
    val cust = customerForPayment!!
    var amountStr by remember { mutableStateOf(cust.currentDebt.toString()) }
    var method by remember { mutableStateOf("CASH") }
    var note by remember { mutableStateOf("Règlement acompte dette") }

    AlertDialog(
      onDismissRequest = { customerForPayment = null },
      title = { Text("Encaisser un règlement de crédit", fontWeight = FontWeight.Bold, fontSize = 15.sp) },
      text = {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
          Text("Client : ${cust.name}", fontWeight = FontWeight.SemiBold)
          Text(
            text = "Dette restante : ${Formatters.formatCurrency(cust.currentDebt)}",
            color = StatusRed,
            fontWeight = FontWeight.Bold
          )

          OutlinedTextField(
            value = amountStr,
            onValueChange = { amountStr = it },
            label = { Text("Montant remboursé (FCFA)") },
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
                  modifier = Modifier.padding(vertical = 8.dp)
                )
              }
            }
          }

          OutlinedTextField(
            value = note,
            onValueChange = { note = it },
            label = { Text("Note / Référence") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
          )
        }
      },
      confirmButton = {
        Button(
          onClick = {
            val amount = amountStr.toLongOrNull() ?: 0L
            if (amount > 0) {
              viewModel.recordCustomerDebtPayment(cust, amount, method, note)
              customerForPayment = null
            }
          },
          colors = ButtonDefaults.buttonColors(containerColor = FertilaGreenPrimary)
        ) {
          Text("Valider l'encaissement")
        }
      },
      dismissButton = {
        TextButton(onClick = { customerForPayment = null }) {
          Text("Annuler")
        }
      }
    )
  }

  // New Customer Dialog
  if (showNewCustomerDialog) {
    var name by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var address by remember { mutableStateOf("") }
    var limitStr by remember { mutableStateOf("150000") }

    AlertDialog(
      onDismissRequest = { showNewCustomerDialog = false },
      title = { Text("Créer une fiche client", fontWeight = FontWeight.Bold) },
      text = {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
          OutlinedTextField(
            value = name,
            onValueChange = { name = it },
            label = { Text("Nom complet ou Nom de boutique") },
            placeholder = { Text("ex: Mme Ngo Bilong") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
          )
          OutlinedTextField(
            value = phone,
            onValueChange = { phone = it },
            label = { Text("Téléphone") },
            placeholder = { Text("+237 6...") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
          )
          OutlinedTextField(
            value = address,
            onValueChange = { address = it },
            label = { Text("Adresse / Quartier") },
            placeholder = { Text("ex: Marché Central, Yaoundé") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
          )
          OutlinedTextField(
            value = limitStr,
            onValueChange = { limitStr = it },
            label = { Text("Plafond de crédit autorisé (FCFA)") },
            placeholder = { Text("150000") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
          )
        }
      },
      confirmButton = {
        Button(
          onClick = {
            if (name.isNotBlank()) {
              val limit = limitStr.toLongOrNull() ?: 100000L
              viewModel.addCustomer(name, phone, address, limit)
              showNewCustomerDialog = false
            }
          },
          colors = ButtonDefaults.buttonColors(containerColor = FertilaGreenPrimary)
        ) {
          Text("Enregistrer")
        }
      },
      dismissButton = {
        TextButton(onClick = { showNewCustomerDialog = false }) {
          Text("Annuler")
        }
      }
    )
  }
}

@Composable
fun CustomerCard(
  customer: Customer,
  onRecordPayment: () -> Unit
) {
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
          Text(text = customer.name, fontWeight = FontWeight.Bold, fontSize = 14.sp, color = Color(0xFF0F172A))
          if (customer.phone.isNotBlank() || customer.address.isNotBlank()) {
            Text(
              text = "${customer.phone} • ${customer.address}",
              fontSize = 11.sp,
              color = Color(0xFF64748B)
            )
          }
          Text(
            text = "Limite de crédit : ${Formatters.formatCurrency(customer.creditLimit)}",
            fontSize = 11.sp,
            color = Color(0xFF334155)
          )
        }

        if (customer.currentDebt > 0) {
          Button(
            onClick = onRecordPayment,
            colors = ButtonDefaults.buttonColors(containerColor = FertilaGreenPrimary),
            shape = RoundedCornerShape(6.dp),
            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
            modifier = Modifier.height(34.dp)
          ) {
            Icon(imageVector = Icons.Default.AttachMoney, contentDescription = null, modifier = Modifier.size(16.dp))
            Spacer(modifier = Modifier.width(2.dp))
            Text("Encaisser", fontSize = 11.sp)
          }
        }
      }

      if (customer.currentDebt > 0) {
        Spacer(modifier = Modifier.height(6.dp))
        HorizontalDivider(color = NeutralBorder)
        Spacer(modifier = Modifier.height(6.dp))

        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.SpaceBetween,
          verticalAlignment = Alignment.CenterVertically
        ) {
          Text("Dette en cours :", fontSize = 12.sp, color = Color.Gray)
          Text(
            text = Formatters.formatCurrency(customer.currentDebt),
            fontWeight = FontWeight.Black,
            fontSize = 15.sp,
            color = StatusRed,
            fontFamily = FontFamily.Monospace
          )
        }
      }
    }
  }
}
