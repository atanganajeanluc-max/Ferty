package com.example.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CloudSync
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.Save
import androidx.compose.material.icons.filled.Security
import androidx.compose.material.icons.filled.Store
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.model.StoreSettings
import com.example.ui.theme.FertilaGreenContainer
import com.example.ui.theme.FertilaGreenDark
import com.example.ui.theme.FertilaGreenPrimary
import com.example.ui.theme.FertilaOnGreenContainer
import com.example.ui.theme.NeutralBorder
import com.example.ui.viewmodel.FertilaViewModel

@Composable
fun SettingsScreen(viewModel: FertilaViewModel) {
  val settings by viewModel.storeSettings.collectAsState()
  val currentUser by viewModel.currentUser.collectAsState()
  val pendingSyncCount by viewModel.pendingSyncCount.collectAsState()

  var storeName by remember(settings) { mutableStateOf(settings?.storeName ?: "") }
  var slogan by remember(settings) { mutableStateOf(settings?.slogan ?: "") }
  var city by remember(settings) { mutableStateOf(settings?.city ?: "") }
  var phone by remember(settings) { mutableStateOf(settings?.phone ?: "") }
  var taxRateStr by remember(settings) { mutableStateOf((settings?.taxRatePercent ?: 0.0).toString()) }
  var footer by remember(settings) { mutableStateOf(settings?.receiptFooter ?: "") }

  Column(
    modifier = Modifier
      .fillMaxSize()
      .background(Color(0xFFF8FAFC))
      .verticalScroll(rememberScrollState())
      .padding(14.dp),
    verticalArrangement = Arrangement.spacedBy(14.dp)
  ) {
    val textFieldColors = androidx.compose.material3.OutlinedTextFieldDefaults.colors(
      focusedTextColor = Color(0xFF0F172A),
      unfocusedTextColor = Color(0xFF0F172A),
      focusedLabelColor = FertilaGreenDark,
      unfocusedLabelColor = Color(0xFF64748B),
      focusedBorderColor = FertilaGreenDark,
      unfocusedBorderColor = Color(0xFFCBD5E1)
    )

    // Section 1: Store & Receipt Configuration
    Card(
      shape = RoundedCornerShape(12.dp),
      colors = CardDefaults.cardColors(containerColor = Color.White, contentColor = Color(0xFF0F172A)),
      border = androidx.compose.foundation.BorderStroke(1.dp, NeutralBorder)
    ) {
      Column(
        modifier = Modifier.padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
      ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
          Icon(imageVector = Icons.Default.Store, contentDescription = null, tint = FertilaGreenPrimary)
          Spacer(modifier = Modifier.width(8.dp))
          Text(text = "Informations de l'Entreprise & Tickets", fontWeight = FontWeight.Bold, fontSize = 15.sp, color = Color(0xFF0F172A))
        }

        OutlinedTextField(
          value = storeName,
          onValueChange = { storeName = it },
          label = { Text("Nom commercial de la boutique") },
          singleLine = true,
          colors = textFieldColors,
          modifier = Modifier.fillMaxWidth()
        )

        OutlinedTextField(
          value = slogan,
          onValueChange = { slogan = it },
          label = { Text("Slogan commercial") },
          singleLine = true,
          colors = textFieldColors,
          modifier = Modifier.fillMaxWidth()
        )

        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
          OutlinedTextField(
            value = city,
            onValueChange = { city = it },
            label = { Text("Ville & Pays") },
            singleLine = true,
            colors = textFieldColors,
            modifier = Modifier.weight(1f)
          )
          OutlinedTextField(
            value = phone,
            onValueChange = { phone = it },
            label = { Text("Téléphone") },
            singleLine = true,
            colors = textFieldColors,
            modifier = Modifier.weight(1f)
          )
        }

        OutlinedTextField(
          value = taxRateStr,
          onValueChange = { taxRateStr = it },
          label = { Text("Taux de TVA applicable (%) — ex: 0.0 ou 19.25") },
          singleLine = true,
          colors = textFieldColors,
          modifier = Modifier.fillMaxWidth()
        )

        OutlinedTextField(
          value = footer,
          onValueChange = { footer = it },
          label = { Text("Message de bas de ticket de caisse") },
          singleLine = true,
          colors = textFieldColors,
          modifier = Modifier.fillMaxWidth()
        )

        Button(
          onClick = {
            val tax = taxRateStr.toDoubleOrNull() ?: 0.0
            viewModel.updateStoreSettings(
              StoreSettings(
                id = 1,
                storeName = storeName,
                slogan = slogan,
                city = city,
                phone = phone,
                taxRatePercent = tax,
                currency = "FCFA",
                receiptHeader = storeName,
                receiptFooter = footer
              )
            )
          },
          colors = ButtonDefaults.buttonColors(containerColor = FertilaGreenPrimary),
          shape = RoundedCornerShape(8.dp),
          modifier = Modifier.fillMaxWidth()
        ) {
          Icon(imageVector = Icons.Default.Save, contentDescription = null, modifier = Modifier.size(16.dp))
          Spacer(modifier = Modifier.width(6.dp))
          Text("Enregistrer les modifications")
        }
      }
    }

    // Section 2: Offline Synchronization Engine
    Card(
      shape = RoundedCornerShape(12.dp),
      colors = CardDefaults.cardColors(containerColor = Color.White, contentColor = Color(0xFF0F172A)),
      border = androidx.compose.foundation.BorderStroke(1.dp, NeutralBorder)
    ) {
      Column(
        modifier = Modifier.padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
      ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
          Icon(imageVector = Icons.Default.CloudSync, contentDescription = null, tint = FertilaGreenDark)
          Spacer(modifier = Modifier.width(8.dp))
          Text(text = "Synchronisation & Données Hors-Ligne", fontWeight = FontWeight.Bold, fontSize = 15.sp, color = Color(0xFF0F172A))
        }

        Surface(
          shape = RoundedCornerShape(8.dp),
          color = Color(0xFFF1F5F9),
          modifier = Modifier.fillMaxWidth()
        ) {
          Column(modifier = Modifier.padding(12.dp)) {
            Text(
              text = "Base de données locale Room (SQLite) active.",
              fontSize = 12.sp,
              fontWeight = FontWeight.SemiBold,
              color = Color(0xFF0F172A)
            )
            Text(
              text = "Toutes vos opérations sont sauvegardées instantanément sur cet appareil, même sans connexion Internet. Lorsque le réseau est disponible, les modifications sont synchronisées sans conflit.",
              fontSize = 11.sp,
              color = Color(0xFF334155)
            )
            Spacer(modifier = Modifier.height(4.dp))
            Text(
              text = "File d'attente locale : $pendingSyncCount opération(s) en attente.",
              fontSize = 12.sp,
              fontWeight = FontWeight.Bold,
              color = FertilaGreenPrimary
            )
          }
        }

        Button(
          onClick = { viewModel.triggerSync() },
          colors = ButtonDefaults.buttonColors(containerColor = FertilaGreenDark),
          shape = RoundedCornerShape(8.dp),
          modifier = Modifier.fillMaxWidth()
        ) {
          Icon(imageVector = Icons.Default.CloudSync, contentDescription = null, modifier = Modifier.size(16.dp))
          Spacer(modifier = Modifier.width(6.dp))
          Text("Synchroniser maintenant")
        }
      }
    }

    // Section 3: User Role & Security
    Card(
      shape = RoundedCornerShape(12.dp),
      colors = CardDefaults.cardColors(containerColor = Color.White),
      border = androidx.compose.foundation.BorderStroke(1.dp, NeutralBorder)
    ) {
      Column(
        modifier = Modifier.padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
      ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
          Icon(imageVector = Icons.Default.Security, contentDescription = null, tint = FertilaGreenPrimary)
          Spacer(modifier = Modifier.width(8.dp))
          Text(text = "Sécurité & Rôles (RBAC)", fontWeight = FontWeight.Bold, fontSize = 15.sp)
        }

        Text(
          text = "Utilisateur connecté : ${currentUser.fullName} (${currentUser.role})",
          fontSize = 12.sp,
          fontWeight = FontWeight.SemiBold
        )
        Text(
          text = "Les rôles permettent de verrouiller les fonctions critiques (seuls l'Administrateur et le Gérant peuvent annuler une vente validée ou modifier les prix d'achat).",
          fontSize = 11.sp,
          color = Color.Gray
        )
      }
    }
  }
}
