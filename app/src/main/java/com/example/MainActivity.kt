package com.example

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CreditCard
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.Inventory
import androidx.compose.material.icons.filled.LocalShipping
import androidx.compose.material.icons.filled.MoreHoriz
import androidx.compose.material.icons.filled.Payments
import androidx.compose.material.icons.filled.PointOfSale
import androidx.compose.material.icons.filled.Receipt
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.ui.components.ReceiptDialog
import com.example.ui.components.TopHeader
import com.example.ui.screens.CashExpenseScreen
import com.example.ui.screens.DashboardScreen
import com.example.ui.screens.DebtsScreen
import com.example.ui.screens.InventoryScreen
import com.example.ui.screens.PosScreen
import com.example.ui.screens.ReportsScreen
import com.example.ui.screens.SettingsScreen
import com.example.ui.screens.SuppliersScreen
import com.example.ui.theme.FertilaGreenContainer
import com.example.ui.theme.FertilaGreenDark
import com.example.ui.theme.FertilaGreenPrimary
import com.example.ui.theme.FertilaTheme
import com.example.ui.viewmodel.FertilaViewModel
import com.example.ui.viewmodel.NavigationTab

data class BottomNavItem(
  val tab: NavigationTab,
  val label: String,
  val icon: ImageVector
)

class MainActivity : ComponentActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    enableEdgeToEdge()
    setContent {
      FertilaTheme {
        FertilaApp()
      }
    }
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun FertilaApp(viewModel: FertilaViewModel = viewModel()) {
  val activeTab by viewModel.activeTab.collectAsState()
  val currentBoutique by viewModel.currentBoutique.collectAsState()
  val boutiques by viewModel.boutiques.collectAsState()
  val currentUser by viewModel.currentUser.collectAsState()
  val pendingSyncCount by viewModel.pendingSyncCount.collectAsState()
  val storeSettings by viewModel.storeSettings.collectAsState()
  val lastSaleReceipt by viewModel.lastSaleReceipt.collectAsState()
  val userMessage by viewModel.userMessage.collectAsState()

  val snackbarHostState = remember { SnackbarHostState() }

  LaunchedEffect(userMessage) {
    userMessage?.let { msg ->
      snackbarHostState.showSnackbar(msg)
      viewModel.clearToast()
    }
  }

  var showMoreSheet by remember { mutableStateOf(false) }

  val mainNavItems = listOf(
    BottomNavItem(NavigationTab.POS, "Caisse", Icons.Default.PointOfSale),
    BottomNavItem(NavigationTab.INVENTORY, "Stocks", Icons.Default.Inventory),
    BottomNavItem(NavigationTab.DEBTS, "Crédits", Icons.Default.CreditCard),
    BottomNavItem(NavigationTab.DASHBOARD, "Bilan", Icons.Default.Dashboard)
  )

  val isMoreTabActive = activeTab in listOf(
    NavigationTab.CASH_EXPENSE,
    NavigationTab.SUPPLIERS,
    NavigationTab.REPORTS,
    NavigationTab.SETTINGS
  )

  Scaffold(
    snackbarHost = { SnackbarHost(snackbarHostState) },
    topBar = {
      TopHeader(
        currentBoutique = currentBoutique,
        boutiques = boutiques,
        currentUser = currentUser,
        pendingSyncCount = pendingSyncCount,
        onSwitchBoutique = { viewModel.switchBoutique(it) },
        onSwitchUser = { viewModel.switchUser(it) },
        onTriggerSync = { viewModel.triggerSync() },
        onNavigateToStocks = { viewModel.setActiveTab(NavigationTab.INVENTORY) },
        onAddBoutique = { name, code, city, addr, phone ->
          viewModel.addBoutique(name, code, city, addr, phone)
        }
      )
    },
    bottomBar = {
      NavigationBar(
        modifier = Modifier
          .fillMaxWidth()
          .navigationBarsPadding(),
        containerColor = Color.White,
        tonalElevation = 8.dp
      ) {
        mainNavItems.forEach { item ->
          val isSelected = activeTab == item.tab
          NavigationBarItem(
            selected = isSelected,
            onClick = { viewModel.setActiveTab(item.tab) },
            icon = {
              Icon(
                imageVector = item.icon,
                contentDescription = item.label,
                modifier = Modifier.size(24.dp)
              )
            },
            label = {
              Text(
                text = item.label,
                fontSize = 11.sp,
                fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
                maxLines = 1
              )
            },
            colors = NavigationBarItemDefaults.colors(
              selectedIconColor = FertilaGreenDark,
              selectedTextColor = FertilaGreenDark,
              indicatorColor = FertilaGreenContainer,
              unselectedIconColor = Color(0xFF64748B),
              unselectedTextColor = Color(0xFF64748B)
            )
          )
        }

        // 5th Item: Plus / Menu (Trésorerie, Grossistes, Journal, Réglages)
        NavigationBarItem(
          selected = isMoreTabActive,
          onClick = { showMoreSheet = true },
          icon = {
            Icon(
              imageVector = when (activeTab) {
                NavigationTab.CASH_EXPENSE -> Icons.Default.Payments
                NavigationTab.SUPPLIERS -> Icons.Default.LocalShipping
                NavigationTab.REPORTS -> Icons.Default.Receipt
                NavigationTab.SETTINGS -> Icons.Default.Settings
                else -> Icons.Default.MoreHoriz
              },
              contentDescription = "Plus",
              modifier = Modifier.size(24.dp)
            )
          },
          label = {
            Text(
              text = when (activeTab) {
                NavigationTab.CASH_EXPENSE -> "Trésor"
                NavigationTab.SUPPLIERS -> "Grossistes"
                NavigationTab.REPORTS -> "Journal"
                NavigationTab.SETTINGS -> "Réglages"
                else -> "Plus..."
              },
              fontSize = 11.sp,
              fontWeight = if (isMoreTabActive) FontWeight.Bold else FontWeight.Medium,
              maxLines = 1
            )
          },
          colors = NavigationBarItemDefaults.colors(
            selectedIconColor = FertilaGreenDark,
            selectedTextColor = FertilaGreenDark,
            indicatorColor = FertilaGreenContainer,
            unselectedIconColor = Color(0xFF64748B),
            unselectedTextColor = Color(0xFF64748B)
          )
        )
      }
    }
  ) { innerPadding ->
    Box(
      modifier = Modifier
        .fillMaxSize()
        .padding(innerPadding)
    ) {
      when (activeTab) {
        NavigationTab.POS -> PosScreen(viewModel = viewModel)
        NavigationTab.INVENTORY -> InventoryScreen(viewModel = viewModel)
        NavigationTab.DEBTS -> DebtsScreen(viewModel = viewModel)
        NavigationTab.DASHBOARD -> DashboardScreen(viewModel = viewModel)
        NavigationTab.CASH_EXPENSE -> CashExpenseScreen(viewModel = viewModel)
        NavigationTab.SUPPLIERS -> SuppliersScreen(viewModel = viewModel)
        NavigationTab.REPORTS -> ReportsScreen(viewModel = viewModel)
        NavigationTab.SETTINGS -> SettingsScreen(viewModel = viewModel)
      }

      // Receipt Preview Modal when a sale is finalized
      lastSaleReceipt?.let { (sale, items) ->
        ReceiptDialog(
          sale = sale,
          items = items,
          settings = storeSettings,
          onDismiss = { viewModel.dismissReceipt() }
        )
      }

      // Bottom Sheet for additional modules (Trésorerie, Grossistes, Journal, Paramètres)
      if (showMoreSheet) {
        ModalBottomSheet(
          onDismissRequest = { showMoreSheet = false },
          containerColor = Color.White
        ) {
          Column(
            modifier = Modifier
              .fillMaxWidth()
              .padding(horizontal = 20.dp)
              .padding(bottom = 28.dp)
          ) {
            Text(
              text = "Autres modules FERTY",
              fontSize = 17.sp,
              fontWeight = FontWeight.Bold,
              color = FertilaGreenDark
            )
            Text(
              text = "Accédez aux outils complémentaires de gestion",
              fontSize = 12.sp,
              color = Color.Gray
            )

            Spacer(modifier = Modifier.height(16.dp))

            listOf(
              Triple(NavigationTab.CASH_EXPENSE, "Trésorerie & Dépenses", Icons.Default.Payments),
              Triple(NavigationTab.SUPPLIERS, "Grossistes & Fournisseurs", Icons.Default.LocalShipping),
              Triple(NavigationTab.REPORTS, "Journal des Ventes", Icons.Default.Receipt),
              Triple(NavigationTab.SETTINGS, "Réglages & Boutique", Icons.Default.Settings)
            ).forEach { (tab, label, icon) ->
              val isSelected = activeTab == tab
              Surface(
                shape = RoundedCornerShape(12.dp),
                color = if (isSelected) FertilaGreenContainer else Color(0xFFF8FAFC),
                border = androidx.compose.foundation.BorderStroke(
                  1.dp,
                  if (isSelected) FertilaGreenPrimary else Color(0xFFE2E8F0)
                ),
                modifier = Modifier
                  .fillMaxWidth()
                  .padding(vertical = 4.dp)
                  .clickable {
                    viewModel.setActiveTab(tab)
                    showMoreSheet = false
                  }
              ) {
                Row(
                  modifier = Modifier.padding(14.dp),
                  verticalAlignment = androidx.compose.ui.Alignment.CenterVertically
                ) {
                  Icon(
                    imageVector = icon,
                    contentDescription = label,
                    tint = if (isSelected) FertilaGreenDark else Color(0xFF334155),
                    modifier = Modifier.size(24.dp)
                  )
                  Spacer(modifier = Modifier.width(12.dp))
                  Text(
                    text = label,
                    fontSize = 14.sp,
                    fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
                    color = if (isSelected) FertilaGreenDark else Color(0xFF0F172A)
                  )
                }
              }
            }
          }
        }
      }
    }
  }
}
