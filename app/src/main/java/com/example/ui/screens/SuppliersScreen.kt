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
import androidx.compose.material.icons.filled.LocalShipping
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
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
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.model.Supplier
import com.example.ui.theme.FertilaAmberAccent
import com.example.ui.theme.FertilaGreenPrimary
import com.example.ui.theme.NeutralBorder
import com.example.ui.viewmodel.FertilaViewModel
import com.example.util.Formatters

@Composable
fun SuppliersScreen(viewModel: FertilaViewModel) {
  val suppliers by viewModel.suppliers.collectAsState()
  val kpis by viewModel.dashboardKpis.collectAsState()
  var showNewSupplierDialog by remember { mutableStateOf(false) }

  Column(
    modifier = Modifier
      .fillMaxSize()
      .background(Color(0xFFF8FAFC))
  ) {
    // Total Debt to Suppliers Banner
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
          Text("Dettes totales dues aux grossistes :", fontSize = 11.sp, color = Color.Gray)
          Text(
            text = Formatters.formatCurrency(kpis.totalSupplierDebtOwed),
            fontSize = 18.sp,
            fontWeight = FontWeight.Black,
            color = FertilaAmberAccent,
            fontFamily = FontFamily.Monospace
          )
        }

        Button(
          onClick = { showNewSupplierDialog = true },
          colors = ButtonDefaults.buttonColors(containerColor = FertilaGreenPrimary),
          shape = RoundedCornerShape(8.dp),
          contentPadding = PaddingValues(horizontal = 10.dp, vertical = 8.dp)
        ) {
          Icon(imageVector = Icons.Default.Add, contentDescription = null, modifier = Modifier.size(16.dp))
          Spacer(modifier = Modifier.width(4.dp))
          Text("Nouveau grossiste", fontSize = 12.sp)
        }
      }
    }

    if (suppliers.isEmpty()) {
      Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        Text("Aucun fournisseur enregistré.", color = Color.Gray, fontSize = 13.sp)
      }
    } else {
      LazyColumn(
        modifier = Modifier
          .fillMaxSize()
          .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
      ) {
        items(suppliers) { supplier ->
          SupplierCard(supplier = supplier)
        }
      }
    }
  }

  // New Supplier Dialog
  if (showNewSupplierDialog) {
    var name by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var address by remember { mutableStateOf("") }

    AlertDialog(
      onDismissRequest = { showNewSupplierDialog = false },
      title = { Text("Créer une fiche fournisseur", fontWeight = FontWeight.Bold) },
      text = {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
          OutlinedTextField(
            value = name,
            onValueChange = { name = it },
            label = { Text("Raison sociale ou Nom du grossiste") },
            placeholder = { Text("ex: SOCATUR Grossiste Agro") },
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
            label = { Text("Adresse / Zone / Ville") },
            placeholder = { Text("ex: Zone Industrielle Bassa, Douala") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
          )
        }
      },
      confirmButton = {
        Button(
          onClick = {
            if (name.isNotBlank()) {
              viewModel.addSupplier(name, phone, address)
              showNewSupplierDialog = false
            }
          },
          colors = ButtonDefaults.buttonColors(containerColor = FertilaGreenPrimary)
        ) {
          Text("Enregistrer")
        }
      },
      dismissButton = {
        TextButton(onClick = { showNewSupplierDialog = false }) {
          Text("Annuler")
        }
      }
    )
  }
}

@Composable
fun SupplierCard(supplier: Supplier) {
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
          Text(text = supplier.name, fontWeight = FontWeight.Bold, fontSize = 14.sp, color = Color(0xFF0F172A))
          Text(
            text = "${supplier.phone} • ${supplier.address}",
            fontSize = 11.sp,
            color = Color(0xFF64748B)
          )
        }

        Icon(
          imageVector = Icons.Default.LocalShipping,
          contentDescription = null,
          tint = FertilaGreenPrimary,
          modifier = Modifier.size(24.dp)
        )
      }

      Spacer(modifier = Modifier.height(6.dp))
      HorizontalDivider(color = NeutralBorder)
      Spacer(modifier = Modifier.height(6.dp))

      Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
      ) {
        Text("Dette restante envers ce fournisseur :", fontSize = 11.sp, color = Color.Gray)
        Text(
          text = Formatters.formatCurrency(supplier.currentDebt),
          fontWeight = FontWeight.Bold,
          fontSize = 13.sp,
          fontFamily = FontFamily.Monospace,
          color = if (supplier.currentDebt > 0) FertilaAmberAccent else Color.DarkGray
        )
      }
    }
  }
}
