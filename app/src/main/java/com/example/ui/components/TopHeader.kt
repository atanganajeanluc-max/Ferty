package com.example.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CloudDone
import androidx.compose.material.icons.filled.CloudSync
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Storefront
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.local.SeedData
import com.example.data.model.AppUser
import com.example.data.model.Boutique
import com.example.ui.theme.FertilaAmberAccent
import com.example.ui.theme.FertilaGreenContainer
import com.example.ui.theme.FertilaGreenDark
import com.example.ui.theme.FertilaGreenLight
import com.example.ui.theme.FertilaGreenPrimary
import com.example.ui.theme.FertilaOnGreenContainer

@Composable
fun TopHeader(
  currentBoutique: Boutique,
  boutiques: List<Boutique>,
  currentUser: AppUser,
  pendingSyncCount: Int,
  lowStockCount: Int = 0,
  onSwitchBoutique: (Boutique) -> Unit,
  onSwitchUser: (AppUser) -> Unit,
  onTriggerSync: () -> Unit,
  onNavigateToStocks: () -> Unit = {},
  onAddBoutique: (String, String, String, String, String) -> Unit
) {
  var showBoutiqueMenu by remember { mutableStateOf(false) }
  var showUserDialog by remember { mutableStateOf(false) }
  var showNewBoutiqueDialog by remember { mutableStateOf(false) }

  Surface(
    modifier = Modifier.fillMaxWidth(),
    color = FertilaGreenDark,
    shadowElevation = 4.dp
  ) {
    Column(
      modifier = Modifier
        .fillMaxWidth()
        .padding(horizontal = 16.dp, vertical = 10.dp)
    ) {
      Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
      ) {
        // App Title & Active Boutique Dropdown
        Row(
          verticalAlignment = Alignment.CenterVertically,
          modifier = Modifier
            .clip(RoundedCornerShape(8.dp))
            .clickable { showBoutiqueMenu = true }
            .padding(vertical = 4.dp, horizontal = 6.dp)
        ) {
          Icon(
            imageVector = Icons.Default.Storefront,
            contentDescription = null,
            tint = FertilaGreenLight,
            modifier = Modifier.size(24.dp)
          )
          Spacer(modifier = Modifier.width(8.dp))
          Column {
            Row(verticalAlignment = Alignment.CenterVertically) {
              Text(
                text = "FERTY",
                fontWeight = FontWeight.Black,
                fontSize = 18.sp,
                letterSpacing = 1.sp,
                color = Color.White
              )
              Spacer(modifier = Modifier.width(6.dp))
              Text(
                text = "▼",
                fontSize = 10.sp,
                color = FertilaGreenLight
              )
            }
            Text(
              text = "${currentBoutique.name} (${currentBoutique.city})",
              fontSize = 12.sp,
              color = Color.White.copy(alpha = 0.85f),
              fontWeight = FontWeight.Medium
            )
          }

          // Boutique Dropdown Menu
          DropdownMenu(
            expanded = showBoutiqueMenu,
            onDismissRequest = { showBoutiqueMenu = false }
          ) {
            Text(
              text = "CHOISIR UN POINT DE VENTE",
              modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
              fontSize = 11.sp,
              fontWeight = FontWeight.Bold,
              color = Color.Gray
            )
            boutiques.forEach { boutique ->
              DropdownMenuItem(
                text = {
                  Column {
                    Text(
                      text = boutique.name,
                      fontWeight = if (boutique.id == currentBoutique.id) FontWeight.Bold else FontWeight.Normal,
                      color = if (boutique.id == currentBoutique.id) FertilaGreenPrimary else Color.Unspecified
                    )
                    Text(
                      text = "${boutique.city} • ${boutique.code}",
                      fontSize = 11.sp,
                      color = Color.Gray
                    )
                  }
                },
                onClick = {
                  onSwitchBoutique(boutique)
                  showBoutiqueMenu = false
                }
              )
            }
            DropdownMenuItem(
              text = {
                Text(
                  text = "+ Ajouter une nouvelle boutique",
                  fontWeight = FontWeight.SemiBold,
                  color = FertilaGreenPrimary
                )
              },
              onClick = {
                showBoutiqueMenu = false
                showNewBoutiqueDialog = true
              }
            )
          }
        }

        // Right side: Offline Sync Status & User Profile Chip
        Row(verticalAlignment = Alignment.CenterVertically) {
          // Sync chip
          Surface(
            shape = RoundedCornerShape(16.dp),
            color = if (pendingSyncCount > 0) FertilaAmberAccent.copy(alpha = 0.2f) else FertilaGreenLight.copy(alpha = 0.2f),
            modifier = Modifier
              .clip(RoundedCornerShape(16.dp))
              .clickable { onTriggerSync() }
              .padding(horizontal = 8.dp, vertical = 4.dp)
          ) {
            Row(
              verticalAlignment = Alignment.CenterVertically,
              modifier = Modifier.padding(horizontal = 4.dp, vertical = 2.dp)
            ) {
              Icon(
                imageVector = if (pendingSyncCount > 0) Icons.Default.CloudSync else Icons.Default.CloudDone,
                contentDescription = "Sync",
                tint = if (pendingSyncCount > 0) FertilaAmberAccent else FertilaGreenLight,
                modifier = Modifier.size(16.dp)
              )
              Spacer(modifier = Modifier.width(4.dp))
              Text(
                text = if (pendingSyncCount > 0) "$pendingSyncCount en attente" else "Hors-ligne actif",
                fontSize = 11.sp,
                fontWeight = FontWeight.Medium,
                color = Color.White
              )
            }
          }

          // Stock Alert Notification Bell Button
          Surface(
            shape = CircleShape,
            color = if (lowStockCount > 0) Color(0xFFEF4444).copy(alpha = 0.25f) else Color.White.copy(alpha = 0.15f),
            modifier = Modifier
              .size(34.dp)
              .clip(CircleShape)
              .clickable { onNavigateToStocks() }
          ) {
            Box(
              contentAlignment = Alignment.Center,
              modifier = Modifier.fillMaxSize()
            ) {
              Icon(
                imageVector = Icons.Default.Notifications,
                contentDescription = "Alertes de stock",
                tint = if (lowStockCount > 0) Color(0xFFEF4444) else Color.White,
                modifier = Modifier.size(18.dp)
              )
              if (lowStockCount > 0) {
                Surface(
                  shape = CircleShape,
                  color = Color(0xFFEF4444),
                  modifier = Modifier
                    .align(Alignment.TopEnd)
                    .padding(2.dp)
                    .size(14.dp)
                ) {
                  Box(contentAlignment = Alignment.Center) {
                    Text(
                      text = lowStockCount.toString(),
                      color = Color.White,
                      fontSize = 8.sp,
                      fontWeight = FontWeight.Black
                    )
                  }
                }
              }
            }
          }

          Spacer(modifier = Modifier.width(8.dp))

          // Current User Profile Button
          Surface(
            shape = CircleShape,
            color = Color.White.copy(alpha = 0.15f),
            modifier = Modifier
              .size(34.dp)
              .clip(CircleShape)
              .clickable { showUserDialog = true }
          ) {
            Box(contentAlignment = Alignment.Center) {
              Text(
                text = currentUser.fullName.take(1).uppercase(),
                fontWeight = FontWeight.Bold,
                fontSize = 14.sp,
                color = Color.White
              )
            }
          }
        }
      }
    }
  }

  // User Switcher Dialog
  if (showUserDialog) {
    AlertDialog(
      onDismissRequest = { showUserDialog = false },
      title = {
        Text("Changer d'utilisateur / Profil", fontWeight = FontWeight.Bold)
      },
      text = {
        Column {
          Text(
            text = "Utilisateur actuel : ${currentUser.fullName} (${currentUser.role})",
            fontSize = 13.sp,
            color = Color.Gray,
            modifier = Modifier.padding(bottom = 12.dp)
          )
          SeedData.defaultUsers.forEach { user ->
            Surface(
              modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 4.dp)
                .clip(RoundedCornerShape(8.dp))
                .clickable {
                  onSwitchUser(user)
                  showUserDialog = false
                },
              color = if (user.id == currentUser.id) FertilaGreenContainer else Color(0xFFF1F5F9)
            ) {
              Row(
                modifier = Modifier.padding(12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
              ) {
                Column {
                  Text(
                    text = user.fullName,
                    fontWeight = FontWeight.SemiBold,
                    color = if (user.id == currentUser.id) FertilaOnGreenContainer else Color.Black
                  )
                  Text(
                    text = "Rôle: ${user.role} • PIN: ${user.pinCode}",
                    fontSize = 12.sp,
                    color = Color.Gray
                  )
                }
                if (user.id == currentUser.id) {
                  Text("Actif", fontWeight = FontWeight.Bold, color = FertilaGreenPrimary, fontSize = 12.sp)
                }
              }
            }
          }
        }
      },
      confirmButton = {
        TextButton(onClick = { showUserDialog = false }) {
          Text("Fermer")
        }
      }
    )
  }

  // New Boutique Dialog
  if (showNewBoutiqueDialog) {
    var bName by remember { mutableStateOf("") }
    var bCode by remember { mutableStateOf("") }
    var bCity by remember { mutableStateOf("Yaoundé") }
    var bAddress by remember { mutableStateOf("") }
    var bPhone by remember { mutableStateOf("") }

    AlertDialog(
      onDismissRequest = { showNewBoutiqueDialog = false },
      title = { Text("Ajouter un point de vente", fontWeight = FontWeight.Bold) },
      text = {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
          OutlinedTextField(
            value = bName,
            onValueChange = { bName = it },
            label = { Text("Nom de la boutique") },
            placeholder = { Text("ex: FERTILA Omnisports") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
          )
          Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(
              value = bCode,
              onValueChange = { bCode = it },
              label = { Text("Code") },
              placeholder = { Text("ex: YDE-03") },
              singleLine = true,
              modifier = Modifier.weight(1f)
            )
            OutlinedTextField(
              value = bCity,
              onValueChange = { bCity = it },
              label = { Text("Ville") },
              placeholder = { Text("Yaoundé") },
              singleLine = true,
              modifier = Modifier.weight(1f)
            )
          }
          OutlinedTextField(
            value = bAddress,
            onValueChange = { bAddress = it },
            label = { Text("Adresse / Quartier") },
            placeholder = { Text("ex: Face Stade Omnisports") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
          )
          OutlinedTextField(
            value = bPhone,
            onValueChange = { bPhone = it },
            label = { Text("Téléphone") },
            placeholder = { Text("+237 6...") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
          )
        }
      },
      confirmButton = {
        Button(
          onClick = {
            if (bName.isNotBlank() && bCode.isNotBlank()) {
              onAddBoutique(bName, bCode, bCity, bAddress, bPhone)
              showNewBoutiqueDialog = false
            }
          },
          colors = ButtonDefaults.buttonColors(containerColor = FertilaGreenPrimary)
        ) {
          Text("Créer")
        }
      },
      dismissButton = {
        TextButton(onClick = { showNewBoutiqueDialog = false }) {
          Text("Annuler")
        }
      }
    )
  }
}
