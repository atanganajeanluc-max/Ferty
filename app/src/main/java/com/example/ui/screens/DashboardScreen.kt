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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowForward
import androidx.compose.material.icons.filled.AttachMoney
import androidx.compose.material.icons.filled.CreditCard
import androidx.compose.material.icons.filled.Inventory
import androidx.compose.material.icons.filled.PointOfSale
import androidx.compose.material.icons.filled.ReceiptLong
import androidx.compose.material.icons.filled.Savings
import androidx.compose.material.icons.filled.TrendingUp
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.ui.theme.FertilaAmberAccent
import com.example.ui.theme.FertilaAmberContainer
import com.example.ui.theme.FertilaGreenContainer
import com.example.ui.theme.FertilaGreenDark
import com.example.ui.theme.FertilaGreenLight
import com.example.ui.theme.FertilaGreenPrimary
import com.example.ui.theme.FertilaOnAmberContainer
import com.example.ui.theme.FertilaOnGreenContainer
import com.example.ui.theme.NeutralBorder
import com.example.ui.theme.NeutralDark
import com.example.ui.theme.StatusBlue
import com.example.ui.theme.StatusBlueContainer
import com.example.ui.theme.StatusRed
import com.example.ui.viewmodel.FertilaViewModel
import com.example.ui.viewmodel.NavigationTab
import com.example.util.Formatters

@Composable
fun DashboardScreen(viewModel: FertilaViewModel) {
  val kpis by viewModel.dashboardKpis.collectAsState()
  val lowStockProducts by viewModel.lowStockProducts.collectAsState()
  val sales by viewModel.sales.collectAsState()
  val currentBoutique by viewModel.currentBoutique.collectAsState()

  Column(
    modifier = Modifier
      .fillMaxSize()
      .background(Color(0xFFF8FAFC))
      .verticalScroll(rememberScrollState())
      .padding(14.dp),
    verticalArrangement = Arrangement.spacedBy(14.dp)
  ) {
    // Top Hero Card: Today's Revenue & Net Profit
    Card(
      shape = RoundedCornerShape(14.dp),
      colors = CardDefaults.cardColors(containerColor = FertilaGreenDark),
      elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
    ) {
      Column(
        modifier = Modifier
          .fillMaxWidth()
          .padding(16.dp)
      ) {
        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.SpaceBetween,
          verticalAlignment = Alignment.CenterVertically
        ) {
          Column {
            Text(
              text = "CHIFFRE D'AFFAIRES (AUJOURD'HUI)",
              fontSize = 11.sp,
              fontWeight = FontWeight.Bold,
              color = FertilaGreenLight,
              letterSpacing = 0.5.sp
            )
            Text(
              text = Formatters.formatCurrency(kpis.todaySalesTotal),
              fontSize = 24.sp,
              fontWeight = FontWeight.Black,
              fontFamily = FontFamily.Monospace,
              color = Color.White
            )
          }

          Surface(
            shape = RoundedCornerShape(20.dp),
            color = Color.White.copy(alpha = 0.15f)
          ) {
            Text(
              text = "${kpis.todaySalesCount} ventes",
              fontSize = 12.sp,
              fontWeight = FontWeight.SemiBold,
              color = Color.White,
              modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
            )
          }
        }

        Spacer(modifier = Modifier.height(14.dp))
        HorizontalDivider(color = Color.White.copy(alpha = 0.15f))
        Spacer(modifier = Modifier.height(14.dp))

        // Three Sub-metrics: Gross Margin, Expenses, Net Profit
        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.SpaceBetween
        ) {
          Column {
            Text("Marge brute est.", fontSize = 10.sp, color = Color.White.copy(alpha = 0.7f))
            Text(
              text = Formatters.formatCurrency(kpis.todayGrossMargin),
              fontSize = 13.sp,
              fontWeight = FontWeight.Bold,
              color = Color.White,
              fontFamily = FontFamily.Monospace
            )
          }

          Column {
            Text("Dépenses du jour", fontSize = 10.sp, color = Color.White.copy(alpha = 0.7f))
            Text(
              text = Formatters.formatCurrency(kpis.todayExpensesTotal),
              fontSize = 13.sp,
              fontWeight = FontWeight.Bold,
              color = if (kpis.todayExpensesTotal > 0) Color(0xFFFCA5A5) else Color.White,
              fontFamily = FontFamily.Monospace
            )
          }

          Column(horizontalAlignment = Alignment.End) {
            Text("Bénéfice net est.", fontSize = 10.sp, color = Color.White.copy(alpha = 0.7f))
            Text(
              text = Formatters.formatCurrency(kpis.todayNetProfit),
              fontSize = 13.sp,
              fontWeight = FontWeight.Black,
              color = if (kpis.todayNetProfit >= 0) FertilaGreenLight else StatusRed,
              fontFamily = FontFamily.Monospace
            )
          }
        }
      }
    }

    // Quick Action Bar
    Row(
      modifier = Modifier.fillMaxWidth(),
      horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
      Button(
        onClick = { viewModel.setActiveTab(NavigationTab.POS) },
        colors = ButtonDefaults.buttonColors(containerColor = FertilaGreenPrimary),
        shape = RoundedCornerShape(10.dp),
        modifier = Modifier.weight(1f)
      ) {
        Icon(imageVector = Icons.Default.PointOfSale, contentDescription = null, modifier = Modifier.size(16.dp))
        Spacer(modifier = Modifier.width(4.dp))
        Text("Vente POS", fontSize = 12.sp)
      }

      OutlinedButton(
        onClick = { viewModel.setActiveTab(NavigationTab.CASH_EXPENSE) },
        shape = RoundedCornerShape(10.dp),
        modifier = Modifier.weight(1f)
      ) {
        Icon(imageVector = Icons.Default.ReceiptLong, contentDescription = null, modifier = Modifier.size(16.dp))
        Spacer(modifier = Modifier.width(4.dp))
        Text("Dépense", fontSize = 12.sp)
      }
    }

    // 2x2 Grid of Financial Balance Cards
    Row(
      modifier = Modifier.fillMaxWidth(),
      horizontalArrangement = Arrangement.spacedBy(10.dp)
    ) {
      // Cash in Register Estimate
      MetricCard(
        title = "Espèces en caisse",
        amount = Formatters.formatCurrency(kpis.cashInRegisterEstimate),
        subtitle = "Solde caisse théorique",
        icon = Icons.Default.Savings,
        iconColor = FertilaGreenPrimary,
        bgColor = FertilaGreenContainer,
        modifier = Modifier.weight(1f)
      )

      // Customer Credit Debts
      MetricCard(
        title = "Créances clients",
        amount = Formatters.formatCurrency(kpis.totalCustomerCreditOwed),
        subtitle = "À recouvrer",
        icon = Icons.Default.CreditCard,
        iconColor = StatusRed,
        bgColor = Color(0xFFFEE2E2),
        modifier = Modifier.weight(1f),
        onClick = { viewModel.setActiveTab(NavigationTab.DEBTS) }
      )
    }

    Row(
      modifier = Modifier.fillMaxWidth(),
      horizontalArrangement = Arrangement.spacedBy(10.dp)
    ) {
      // Supplier Debts
      MetricCard(
        title = "Dettes fournisseurs",
        amount = Formatters.formatCurrency(kpis.totalSupplierDebtOwed),
        subtitle = "À régler aux grossistes",
        icon = Icons.Default.AttachMoney,
        iconColor = FertilaAmberAccent,
        bgColor = FertilaAmberContainer,
        modifier = Modifier.weight(1f),
        onClick = { viewModel.setActiveTab(NavigationTab.SUPPLIERS) }
      )

      // Total Inventory Valuation
      MetricCard(
        title = "Valeur du stock",
        amount = Formatters.formatCurrency(kpis.totalStockValueAtCost),
        subtitle = "Valorisation au coût d'achat",
        icon = Icons.Default.Inventory,
        iconColor = StatusBlue,
        bgColor = StatusBlueContainer,
        modifier = Modifier.weight(1f),
        onClick = { viewModel.setActiveTab(NavigationTab.INVENTORY) }
      )
    }

    // Low Stock Alert Section
    if (lowStockProducts.isNotEmpty()) {
      Card(
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(containerColor = FertilaAmberContainer),
        border = androidx.compose.foundation.BorderStroke(1.dp, FertilaAmberAccent.copy(alpha = 0.5f))
      ) {
        Column(modifier = Modifier.padding(14.dp)) {
          Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
          ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
              Icon(imageVector = Icons.Default.Warning, contentDescription = null, tint = FertilaAmberAccent)
              Spacer(modifier = Modifier.width(6.dp))
              Text(
                text = "${lowStockProducts.size} produit(s) en rupture / stock faible",
                fontWeight = FontWeight.Bold,
                fontSize = 13.sp,
                color = FertilaOnAmberContainer
              )
            }
            TextButton(onClick = { viewModel.setActiveTab(NavigationTab.INVENTORY) }) {
              Text("Gérer", fontSize = 11.sp, color = FertilaOnAmberContainer, fontWeight = FontWeight.Bold)
            }
          }

          lowStockProducts.take(3).forEach { p ->
            Row(
              modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 3.dp),
              horizontalArrangement = Arrangement.SpaceBetween
            ) {
              Text(text = p.name, fontSize = 12.sp, color = FertilaOnAmberContainer)
              Text(
                text = "Reste: ${Formatters.formatQuantity(p.currentStock, p.unit)} (min: ${p.minStockQuantity})",
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold,
                color = StatusRed
              )
            }
          }
        }
      }
    }

    // Recent Sales Strip
    Card(
      shape = RoundedCornerShape(12.dp),
      colors = CardDefaults.cardColors(containerColor = Color.White),
      border = androidx.compose.foundation.BorderStroke(1.dp, NeutralBorder)
    ) {
      Column(modifier = Modifier.padding(14.dp)) {
        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.SpaceBetween,
          verticalAlignment = Alignment.CenterVertically
        ) {
          Text(text = "Dernières transactions", fontWeight = FontWeight.Bold, fontSize = 14.sp)
          TextButton(onClick = { viewModel.setActiveTab(NavigationTab.REPORTS) }) {
            Text("Voir tout", fontSize = 12.sp, color = FertilaGreenPrimary)
          }
        }

        if (sales.isEmpty()) {
          Text(
            text = "Aucune vente enregistrée pour le moment.",
            fontSize = 12.sp,
            color = Color.Gray,
            modifier = Modifier.padding(vertical = 8.dp)
          )
        } else {
          sales.take(5).forEach { sale ->
            Row(
              modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 6.dp),
              horizontalArrangement = Arrangement.SpaceBetween,
              verticalAlignment = Alignment.CenterVertically
            ) {
              Column {
                Text(text = "#${sale.saleNumber} • ${sale.customerName}", fontWeight = FontWeight.SemiBold, fontSize = 12.sp)
                Text(
                  text = "${Formatters.formatTime(sale.createdAt)} • Mode: ${sale.paymentMethod}",
                  fontSize = 10.sp,
                  color = Color.Gray
                )
              }
              Text(
                text = Formatters.formatCurrency(sale.finalTotal),
                fontWeight = FontWeight.Bold,
                fontSize = 13.sp,
                fontFamily = FontFamily.Monospace,
                color = if (sale.status == "CANCELLED") Color.Gray else FertilaGreenDark
              )
            }
            HorizontalDivider(color = NeutralBorder.copy(alpha = 0.5f))
          }
        }
      }
    }
  }
}

@Composable
fun MetricCard(
  title: String,
  amount: String,
  subtitle: String,
  icon: ImageVector,
  iconColor: Color,
  bgColor: Color,
  modifier: Modifier = Modifier,
  onClick: (() -> Unit)? = null
) {
  Card(
    modifier = modifier
      .then(if (onClick != null) Modifier.clickable { onClick() } else Modifier),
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
        Surface(
          shape = RoundedCornerShape(6.dp),
          color = bgColor,
          modifier = Modifier.size(28.dp)
        ) {
          Box(contentAlignment = Alignment.Center) {
            Icon(imageVector = icon, contentDescription = null, tint = iconColor, modifier = Modifier.size(16.dp))
          }
        }

        if (onClick != null) {
          Icon(imageVector = Icons.Default.ArrowForward, contentDescription = null, modifier = Modifier.size(14.dp), tint = Color.Gray)
        }
      }

      Spacer(modifier = Modifier.height(8.dp))

      Text(text = title, fontSize = 11.sp, color = Color.Gray)
      Text(
        text = amount,
        fontSize = 15.sp,
        fontWeight = FontWeight.Black,
        fontFamily = FontFamily.Monospace,
        color = NeutralDark
      )
      Text(text = subtitle, fontSize = 9.sp, color = Color.DarkGray)
    }
  }
}
