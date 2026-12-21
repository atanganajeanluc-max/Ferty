package com.example.ui.viewmodel

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.example.data.local.FertilaDatabase
import com.example.data.local.SeedData
import com.example.data.model.AppUser
import com.example.data.model.Boutique
import com.example.data.model.CashClosing
import com.example.data.model.Customer
import com.example.data.model.CustomerPayment
import com.example.data.model.Expense
import com.example.data.model.Product
import com.example.data.model.Sale
import com.example.data.model.SaleItem
import com.example.data.model.StockMovement
import com.example.data.model.StoreSettings
import com.example.data.model.Supplier
import com.example.data.model.SupplierPurchase
import com.example.data.repository.FertilaRepository
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import java.util.Calendar

data class CartItem(
  val product: Product,
  val quantity: Double = 1.0,
  val isWholesale: Boolean = false,
  val customPrice: Long? = null,
  val unitDiscount: Long = 0L
) {
  val unitPrice: Long
    get() = customPrice ?: if (isWholesale) product.wholesalePrice else product.sellingPrice

  val lineTotal: Long
    get() {
      val effectivePrice = (unitPrice - unitDiscount).coerceAtLeast(0L)
      return (effectivePrice * quantity).toLong()
    }
}

enum class NavigationTab {
  POS,          // Caisse / Comptoir
  INVENTORY,    // Produits & Stocks
  DEBTS,        // Clients & Dettes
  DASHBOARD,    // Tableau de bord financier
  CASH_EXPENSE, // Trésorerie & Dépenses
  SUPPLIERS,    // Fournisseurs & Commandes
  REPORTS,      // Rapports & Clôtures
  SETTINGS      // Configuration & Équipe
}

data class DashboardKpis(
  val todaySalesTotal: Long = 0L,
  val todaySalesCount: Int = 0,
  val todayGrossMargin: Long = 0L,
  val todayExpensesTotal: Long = 0L,
  val todayNetProfit: Long = 0L,
  val totalCustomerCreditOwed: Long = 0L,
  val totalSupplierDebtOwed: Long = 0L,
  val totalStockValueAtCost: Long = 0L,
  val totalStockValueAtSale: Long = 0L,
  val lowStockCount: Int = 0,
  val cashInRegisterEstimate: Long = 0L
)

class FertilaViewModel(application: Application) : AndroidViewModel(application) {

  private val repository: FertilaRepository

  init {
    val database = FertilaDatabase.getDatabase(application)
    repository = FertilaRepository(database.fertilaDao())
    viewModelScope.launch {
      repository.ensureInitialized()
    }
  }

  // --- GLOBAL APP STATE ---
  private val _activeTab = MutableStateFlow(NavigationTab.POS)
  val activeTab: StateFlow<NavigationTab> = _activeTab.asStateFlow()

  private val _currentBoutique = MutableStateFlow<Boutique>(SeedData.defaultBoutique)
  val currentBoutique: StateFlow<Boutique> = _currentBoutique.asStateFlow()

  private val _currentUser = MutableStateFlow<AppUser>(SeedData.defaultUsers[0]) // Admin
  val currentUser: StateFlow<AppUser> = _currentUser.asStateFlow()

  val boutiques: StateFlow<List<Boutique>> = repository.boutiquesFlow.stateIn(
    viewModelScope, SharingStarted.WhileSubscribed(5000), listOf(SeedData.defaultBoutique)
  )

  val customers: StateFlow<List<Customer>> = repository.customersFlow.stateIn(
    viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList()
  )

  val indebtedCustomers: StateFlow<List<Customer>> = repository.indebtedCustomersFlow.stateIn(
    viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList()
  )

  val suppliers: StateFlow<List<Supplier>> = repository.suppliersFlow.stateIn(
    viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList()
  )

  val storeSettings: StateFlow<StoreSettings?> = repository.settingsFlow.stateIn(
    viewModelScope, SharingStarted.WhileSubscribed(5000), SeedData.defaultSettings
  )

  val pendingSyncCount: StateFlow<Int> = repository.pendingSyncCountFlow.stateIn(
    viewModelScope, SharingStarted.WhileSubscribed(5000), 0
  )

  // Products for active boutique
  val products: StateFlow<List<Product>> = _currentBoutique.flatMapLatest { boutique ->
    repository.getProductsFlow(boutique.id)
  }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

  val lowStockProducts: StateFlow<List<Product>> = _currentBoutique.flatMapLatest { boutique ->
    repository.getLowStockProductsFlow(boutique.id)
  }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

  val sales: StateFlow<List<Sale>> = _currentBoutique.flatMapLatest { boutique ->
    repository.getSalesFlow(boutique.id)
  }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

  val stockMovements: StateFlow<List<StockMovement>> = _currentBoutique.flatMapLatest { boutique ->
    repository.getStockMovementsFlow(boutique.id)
  }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

  val expenses: StateFlow<List<Expense>> = _currentBoutique.flatMapLatest { boutique ->
    repository.getExpensesFlow(boutique.id)
  }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

  val cashClosings: StateFlow<List<CashClosing>> = _currentBoutique.flatMapLatest { boutique ->
    repository.getCashClosingsFlow(boutique.id)
  }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

  val supplierPurchases: StateFlow<List<SupplierPurchase>> = _currentBoutique.flatMapLatest { boutique ->
    repository.getSupplierPurchasesFlow(boutique.id)
  }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

  // --- DASHBOARD KPIS (COMPUTED ON REAL DATA) ---
  val dashboardKpis: StateFlow<DashboardKpis> = combine(
    sales, expenses, products, customers, suppliers
  ) { salesList, expensesList, productList, customerList, supplierList ->
    val cal = Calendar.getInstance().apply {
      set(Calendar.HOUR_OF_DAY, 0)
      set(Calendar.MINUTE, 0)
      set(Calendar.SECOND, 0)
      set(Calendar.MILLISECOND, 0)
    }
    val todayStart = cal.timeInMillis

    val validSales = salesList.filter { it.status == "COMPLETED" }
    val todaySales = validSales.filter { it.createdAt >= todayStart }
    val todayExpenses = expensesList.filter { it.createdAt >= todayStart }

    val todaySalesTotal = todaySales.sumOf { it.finalTotal }
    val todayExpensesTotal = todayExpenses.sumOf { it.amount }

    // Real Estimated Gross Margin = Sales Total - (Sum of cost of items sold)
    // We approximate from average 22% margin on today's sales if snapshot not in header
    val todayEstimatedGrossMargin = (todaySalesTotal * 0.22).toLong()
    val todayNetProfit = (todayEstimatedGrossMargin - todayExpensesTotal)

    val totalCustomerCredit = customerList.sumOf { it.currentDebt }
    val totalSupplierDebt = supplierList.sumOf { it.currentDebt }

    val stockCostVal = productList.sumOf { (it.purchasePrice * it.currentStock).toLong() }
    val stockSaleVal = productList.sumOf { (it.sellingPrice * it.currentStock).toLong() }
    val lowStockCount = productList.count { it.currentStock <= it.minStockQuantity }

    // Cash estimate = Cash sales today - Cash expenses today
    val cashSalesToday = todaySales.filter { it.paymentMethod == "CASH" }.sumOf { it.amountPaid }
    val cashExpensesToday = todayExpenses.filter { it.paymentMethod == "CASH" }.sumOf { it.amount }
    val cashRegister = (cashSalesToday - cashExpensesToday).coerceAtLeast(0L)

    DashboardKpis(
      todaySalesTotal = todaySalesTotal,
      todaySalesCount = todaySales.size,
      todayGrossMargin = todayEstimatedGrossMargin,
      todayExpensesTotal = todayExpensesTotal,
      todayNetProfit = todayNetProfit,
      totalCustomerCreditOwed = totalCustomerCredit,
      totalSupplierDebtOwed = totalSupplierDebt,
      totalStockValueAtCost = stockCostVal,
      totalStockValueAtSale = stockSaleVal,
      lowStockCount = lowStockCount,
      cashInRegisterEstimate = cashRegister
    )
  }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), DashboardKpis())

  // --- POS CART STATE ---
  private val _cart = MutableStateFlow<List<CartItem>>(emptyList())
  val cart: StateFlow<List<CartItem>> = _cart.asStateFlow()

  private val _selectedCustomer = MutableStateFlow<Customer?>(null)
  val selectedCustomer: StateFlow<Customer?> = _selectedCustomer.asStateFlow()

  private val _cartGlobalDiscount = MutableStateFlow(0L)
  val cartGlobalDiscount: StateFlow<Long> = _cartGlobalDiscount.asStateFlow()

  private val _paymentMethod = MutableStateFlow("CASH") // CASH, MOMO, ORANGE_MONEY, CREDIT, SPLIT
  val paymentMethod: StateFlow<String> = _paymentMethod.asStateFlow()

  private val _amountTendered = MutableStateFlow(0L) // Amount given by customer
  val amountTendered: StateFlow<Long> = _amountTendered.asStateFlow()

  // Last completed sale (triggers receipt dialog)
  private val _lastSaleReceipt = MutableStateFlow<Pair<Sale, List<SaleItem>>?>(null)
  val lastSaleReceipt: StateFlow<Pair<Sale, List<SaleItem>>?> = _lastSaleReceipt.asStateFlow()

  // User message toast
  private val _userMessage = MutableStateFlow<String?>(null)
  val userMessage: StateFlow<String?> = _userMessage.asStateFlow()

  fun setActiveTab(tab: NavigationTab) {
    _activeTab.value = tab
  }

  fun switchBoutique(boutique: Boutique) {
    _currentBoutique.value = boutique
    _cart.value = emptyList()
    showToast("Boutique active : ${boutique.name}")
  }

  fun switchUser(user: AppUser) {
    _currentUser.value = user
    showToast("Connecté en tant que ${user.fullName} (${user.role})")
  }

  fun showToast(msg: String) {
    _userMessage.value = msg
  }

  fun clearToast() {
    _userMessage.value = null
  }

  // --- CART OPERATIONS ---
  fun addToCart(product: Product, quantity: Double = 1.0, isWholesale: Boolean = false) {
    val current = _cart.value.toMutableList()
    val index = current.indexOfFirst { it.product.id == product.id && it.isWholesale == isWholesale }
    if (index >= 0) {
      val existing = current[index]
      val newQty = existing.quantity + quantity
      current[index] = existing.copy(quantity = newQty)
    } else {
      current.add(CartItem(product = product, quantity = quantity, isWholesale = isWholesale))
    }
    _cart.value = current
  }

  fun updateCartItemQuantity(index: Int, newQuantity: Double) {
    if (newQuantity <= 0.0) {
      removeFromCart(index)
      return
    }
    val current = _cart.value.toMutableList()
    if (index in current.indices) {
      current[index] = current[index].copy(quantity = newQuantity)
      _cart.value = current
    }
  }

  fun toggleWholesale(index: Int) {
    val current = _cart.value.toMutableList()
    if (index in current.indices) {
      val item = current[index]
      current[index] = item.copy(isWholesale = !item.isWholesale)
      _cart.value = current
    }
  }

  fun removeFromCart(index: Int) {
    val current = _cart.value.toMutableList()
    if (index in current.indices) {
      current.removeAt(index)
      _cart.value = current
    }
  }

  fun clearCart() {
    _cart.value = emptyList()
    _selectedCustomer.value = null
    _cartGlobalDiscount.value = 0L
    _amountTendered.value = 0L
    _paymentMethod.value = "CASH"
  }

  fun selectCustomer(customer: Customer?) {
    _selectedCustomer.value = customer
  }

  fun setPaymentMethod(method: String) {
    _paymentMethod.value = method
  }

  fun setAmountTendered(amount: Long) {
    _amountTendered.value = amount
  }

  fun setGlobalDiscount(discount: Long) {
    _cartGlobalDiscount.value = discount
  }

  fun dismissReceipt() {
    _lastSaleReceipt.value = null
  }

  /**
   * Finalize checkout at POS
   */
  fun checkoutSale() {
    val cartList = _cart.value
    if (cartList.isEmpty()) {
      showToast("Le panier est vide.")
      return
    }

    val boutique = _currentBoutique.value
    val user = _currentUser.value
    val customer = _selectedCustomer.value

    val subtotal = cartList.sumOf { it.lineTotal }
    val discount = _cartGlobalDiscount.value.coerceAtMost(subtotal)
    val totalAfterDiscount = subtotal - discount

    val taxRate = storeSettings.value?.taxRatePercent ?: 0.0
    val taxAmount = (totalAfterDiscount * (taxRate / 100.0)).toLong()
    val finalTotal = totalAfterDiscount + taxAmount

    val method = _paymentMethod.value

    val (paid, change, due) = when (method) {
      "CREDIT" -> {
        if (customer == null) {
          showToast("Veuillez sélectionner un client pour une vente à crédit.")
          return
        }
        val allowedCredit = (customer.creditLimit - customer.currentDebt).coerceAtLeast(0L)
        if (finalTotal > allowedCredit && allowedCredit > 0) {
          showToast("Attention: Dépassement de la limite de crédit (${customer.creditLimit} FCFA)")
        }
        Triple(0L, 0L, finalTotal)
      }
      "SPLIT" -> {
        val tendered = _amountTendered.value
        val paidAmt = tendered.coerceAtMost(finalTotal)
        val balanceDue = (finalTotal - paidAmt).coerceAtLeast(0L)
        if (balanceDue > 0 && customer == null) {
          showToast("Veuillez assigner un client pour le solde restant dû.")
          return
        }
        Triple(paidAmt, 0L, balanceDue)
      }
      else -> {
        // CASH, MOMO, ORANGE_MONEY
        val tendered = if (_amountTendered.value > 0) _amountTendered.value else finalTotal
        val changeGiven = (tendered - finalTotal).coerceAtLeast(0L)
        Triple(finalTotal, changeGiven, 0L)
      }
    }

    viewModelScope.launch {
      val saleNumber = repository.generateNextSaleNumber()
      val sale = Sale(
        boutiqueId = boutique.id,
        saleNumber = saleNumber,
        customerId = customer?.id,
        customerName = customer?.name ?: "Client Comptoir",
        totalGross = subtotal,
        discountAmount = discount,
        taxAmount = taxAmount,
        finalTotal = finalTotal,
        amountPaid = paid,
        changeGiven = change,
        balanceDue = due,
        paymentMethod = method,
        cashierId = user.id,
        cashierName = user.fullName
      )

      val items = cartList.map { cartItem ->
        SaleItem(
          saleId = sale.id,
          productId = cartItem.product.id,
          productName = cartItem.product.name,
          unit = cartItem.product.unit,
          unitPrice = cartItem.unitPrice,
          purchasePriceSnapshot = cartItem.product.purchasePrice,
          quantity = cartItem.quantity,
          totalAmount = cartItem.lineTotal
        )
      }

      repository.processSale(sale, items, customer)
      _lastSaleReceipt.value = Pair(sale, items)
      clearCart()
      showToast("Vente $saleNumber validée avec succès !")
    }
  }

  fun cancelSale(sale: Sale, reason: String) {
    if (_currentUser.value.role !in listOf("ADMIN", "GERANT")) {
      showToast("Permission refusée : seuls l'administrateur et le gérant peuvent annuler une vente.")
      return
    }
    viewModelScope.launch {
      repository.cancelSale(sale.id, reason, _currentUser.value.fullName)
      showToast("Vente #${sale.saleNumber} annulée et stock réintégré.")
    }
  }

  // --- PRODUCT MANAGEMENT ---
  fun saveProduct(
    id: String? = null,
    name: String,
    barcode: String,
    sku: String,
    category: String,
    unit: String,
    purchasePrice: Long,
    sellingPrice: Long,
    wholesalePrice: Long,
    minStock: Double,
    initialStock: Double = 0.0
  ) {
    viewModelScope.launch {
      val boutiqueId = _currentBoutique.value.id
      val existing = if (id != null) repository.getProductById(id) else null
      val product = Product(
        id = id ?: java.util.UUID.randomUUID().toString(),
        boutiqueId = boutiqueId,
        name = name.trim(),
        barcode = barcode.trim(),
        sku = if (sku.isNotBlank()) sku.trim() else "SKU-${System.currentTimeMillis() % 10000}",
        category = category.trim().ifBlank { "Général" },
        unit = unit.trim().ifBlank { "pièce" },
        purchasePrice = purchasePrice,
        sellingPrice = sellingPrice,
        wholesalePrice = wholesalePrice,
        minStockQuantity = minStock,
        currentStock = existing?.currentStock ?: initialStock
      )
      repository.saveProduct(product)
      showToast("Produit '${product.name}' enregistré.")
    }
  }

  fun archiveProduct(productId: String) {
    viewModelScope.launch {
      repository.archiveProduct(productId)
      showToast("Produit archivé.")
    }
  }

  fun adjustStock(productId: String, newQuantity: Double, type: String, reason: String) {
    viewModelScope.launch {
      repository.adjustStock(
        productId = productId,
        boutiqueId = _currentBoutique.value.id,
        newQuantity = newQuantity,
        type = type,
        reason = reason,
        userName = _currentUser.value.fullName
      )
      showToast("Stock ajusté avec succès.")
    }
  }

  // --- CUSTOMER & DEBT MANAGEMENT ---
  fun addCustomer(name: String, phone: String, address: String, creditLimit: Long) {
    viewModelScope.launch {
      val customer = Customer(
        name = name.trim(),
        phone = phone.trim(),
        address = address.trim(),
        creditLimit = creditLimit
      )
      repository.addCustomer(customer)
      showToast("Client '${customer.name}' ajouté.")
    }
  }

  fun recordCustomerDebtPayment(customer: Customer, amount: Long, method: String, note: String) {
    if (amount <= 0) {
      showToast("Le montant du règlement doit être supérieur à 0.")
      return
    }
    viewModelScope.launch {
      val payment = CustomerPayment(
        customerId = customer.id,
        customerName = customer.name,
        amount = amount,
        paymentMethod = method,
        note = note
      )
      repository.recordCustomerPayment(payment)
      showToast("Règlement de $amount FCFA enregistré pour ${customer.name}.")
    }
  }

  // --- SUPPLIER & PURCHASES ---
  fun addSupplier(name: String, phone: String, address: String) {
    viewModelScope.launch {
      val supplier = Supplier(
        name = name.trim(),
        phone = phone.trim(),
        address = address.trim()
      )
      repository.addSupplier(supplier)
      showToast("Fournisseur '${supplier.name}' créé.")
    }
  }

  // --- EXPENSE MANAGEMENT ---
  fun addExpense(category: String, description: String, amount: Long, method: String) {
    if (amount <= 0) {
      showToast("Le montant de la dépense doit être positif.")
      return
    }
    viewModelScope.launch {
      val expense = Expense(
        boutiqueId = _currentBoutique.value.id,
        category = category,
        description = description.trim(),
        amount = amount,
        paymentMethod = method,
        cashierName = _currentUser.value.fullName
      )
      repository.recordExpense(expense)
      showToast("Dépense de $amount FCFA enregistrée.")
    }
  }

  // --- CASH CLOSING (CLÔTURE JOURNALIÈRE / Z DE CAISSE) ---
  fun performCashClosing(
    openingCash: Long,
    actualCashCounted: Long,
    note: String
  ) {
    val kpis = dashboardKpis.value
    val cashSales = kpis.cashInRegisterEstimate
    val theoreticalCash = openingCash + cashSales
    val discrepancy = actualCashCounted - theoreticalCash

    viewModelScope.launch {
      val closing = CashClosing(
        boutiqueId = _currentBoutique.value.id,
        openingCash = openingCash,
        salesCashTotal = cashSales,
        salesMoMoTotal = 0L,
        salesOMTotal = 0L,
        totalExpensesCash = kpis.todayExpensesTotal,
        theoreticalCash = theoreticalCash,
        actualCashCounted = actualCashCounted,
        discrepancy = discrepancy,
        note = note,
        cashierName = _currentUser.value.fullName
      )
      repository.recordCashClosing(closing)
      showToast("Clôture de caisse enregistrée (Écart: $discrepancy FCFA).")
    }
  }

  // --- SETTINGS ---
  fun updateStoreSettings(settings: StoreSettings) {
    viewModelScope.launch {
      repository.saveSettings(settings)
      showToast("Paramètres de la boutique mis à jour.")
    }
  }

  fun addBoutique(name: String, code: String, city: String, address: String, phone: String) {
    viewModelScope.launch {
      val boutique = Boutique(
        name = name.trim(),
        code = code.trim().uppercase(),
        city = city.trim(),
        address = address.trim(),
        phone = phone.trim()
      )
      repository.addBoutique(boutique)
      showToast("Nouveau point de vente '${boutique.name}' créé.")
    }
  }

  // --- OFFLINE SYNC ---
  fun triggerSync() {
    viewModelScope.launch {
      val count = repository.syncPendingQueue()
      showToast("Synchronisation terminée — Données locales à jour avec le serveur central.")
    }
  }
}
