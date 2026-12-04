export type AppLanguage = 'en' | 'te';

export interface MobileTranslations {
  languageName: string;
  switchLanguageTo: string;
  appTitle: string;
  tabHome: string;
  tabDelivery: string;
  tabCustomers: string;
  tabPayments: string;
  tabMore: string;
  headerDeliveries: string;
  headerCustomers: string;
  headerPayments: string;
  headerMore: string;
  headerBilling: string;
  headerReports: string;
  headerSettings: string;
  headerCustomerDetails: string;
  signInTitle: string;
  signInSubtitle: string;
  usernameLabel: string;
  passwordLabel: string;
  signInButton: string;
  signingIn: string;
  signOut: string;
  dashboardSubtitle: string;
  todaysMilk: string;
  morningMilk: string;
  eveningMilk: string;
  todaysSales: string;
  todaysCash: string;
  pendingDeliveries: string;
  deliveredCount: string;
  skippedCount: string;
  pendingCount: string;
  activeCustomers: string;
  monthlyCollections: string;
  monthlyOutstanding: string;
  quickActions: string;
  recordMorning: string;
  recordEvening: string;
  viewCustomers: string;
  collectCash: string;
  morning: string;
  evening: string;
  selectAll: string;
  deselectAll: string;
  deliverLabel: string;
  skipLabel: string;
  selectedCustomers: string;
  skippedCustomers: string;
  expectedMilk: string;
  estimatedAmount: string;
  confirmDeliveries: string;
  confirmingDeliveries: string;
  confirmBulkTitle: string;
  confirmBulkMessage: string;
  cancel: string;
  confirm: string;
  searchCustomersPlaceholder: string;
  defaultLabel: string;
  rateLabel: string;
  monthLocked: string;
  statusDelivered: string;
  statusSkipped: string;
  statusPending: string;
  readOnlyManager: string;
  addCustomer: string;
  recordCashPayment: string;
  generateBills: string;
  appUpdates: string;
  checkForUpdates: string;
  checkingUpdates: string;
  updateAvailableTitle: string;
  updateAvailableDesc: string;
  updateNow: string;
  updatingApp: string;
  appUpToDate: string;
  currentVersionLabel: string;
  headerExpenses: string;
  headerAddExpense: string;
  headerExpenseDetail: string;
  headerExpenseReports: string;
  headerAnimals: string;
  feedLabel: string;
  medicineLabel: string;
  otherExpenseLabel: string;
  todayFeed: string;
  todayMedicine: string;
  monthFeed: string;
  monthMedicine: string;
  totalMonthExpenses: string;
  supplierOutstanding: string;
  addExpenseBtn: string;
  operatingSurplus: string;
  milkSalesRevenue: string;
  paidStatus: string;
  unpaidStatus: string;
  exportExcelCsv: string;
  animalsTitle: string;
  allowManagerExpenses: string;
}

const EN: MobileTranslations = {
  languageName: 'English',
  switchLanguageTo: 'తెలుగు',
  appTitle: 'My Dairy',
  tabHome: 'Home',
  tabDelivery: 'Delivery',
  tabCustomers: 'Customers',
  tabPayments: 'Payments',
  tabMore: 'More',
  headerDeliveries: 'Deliveries',
  headerCustomers: 'Customers',
  headerPayments: 'Cash Payments',
  headerMore: 'More',
  headerBilling: 'Monthly Billing',
  headerReports: 'Reports',
  headerSettings: 'Settings & Security',
  headerCustomerDetails: 'Customer Details',
  signInTitle: 'Staff Sign In',
  signInSubtitle: 'Sign in with your Owner or Manager credentials.',
  usernameLabel: 'Username',
  passwordLabel: 'Password',
  signInButton: 'Sign In',
  signingIn: 'Signing in...',
  signOut: 'Sign Out',
  dashboardSubtitle: 'Daily milk, sales, and cash collections',
  todaysMilk: "Today's Total Milk",
  morningMilk: 'Morning Milk',
  eveningMilk: 'Evening Milk',
  todaysSales: "Today's Sales",
  todaysCash: 'Cash Collected Today',
  pendingDeliveries: 'Pending Deliveries',
  deliveredCount: 'Delivered',
  skippedCount: 'Skipped',
  pendingCount: 'Pending',
  activeCustomers: 'Active Customers',
  monthlyCollections: 'Monthly Collections',
  monthlyOutstanding: 'Monthly Outstanding',
  quickActions: 'Quick Actions',
  recordMorning: 'Record Morning Delivery',
  recordEvening: 'Record Evening Delivery',
  viewCustomers: 'View Customers',
  collectCash: 'Collect Cash',
  morning: 'Morning',
  evening: 'Evening',
  selectAll: 'Select All',
  deselectAll: 'Deselect All',
  deliverLabel: 'Deliver',
  skipLabel: 'Skip (0 ml)',
  selectedCustomers: 'Selected',
  skippedCustomers: 'Skipped',
  expectedMilk: 'Total Milk',
  estimatedAmount: 'Total Amount',
  confirmDeliveries: 'Confirm Deliveries',
  confirmingDeliveries: 'Saving Route...',
  confirmBulkTitle: 'Confirm Bulk Deliveries?',
  confirmBulkMessage: 'Save selected customers as Delivered and unselected customers as Skipped?',
  cancel: 'Cancel',
  confirm: 'Confirm',
  searchCustomersPlaceholder: 'Search customer name or phone...',
  defaultLabel: 'Default',
  rateLabel: 'Rate',
  monthLocked: 'Month Locked',
  statusDelivered: 'DELIVERED',
  statusSkipped: 'SKIPPED',
  statusPending: 'PENDING',
  readOnlyManager: 'Read-Only (Manager)',
  addCustomer: 'Add Customer',
  recordCashPayment: 'Record Cash Payment',
  generateBills: 'Generate Bills',
  appUpdates: 'App Updates',
  checkForUpdates: 'Check for Updates',
  checkingUpdates: 'Checking...',
  updateAvailableTitle: 'New Update Available!',
  updateAvailableDesc: 'A newer version of My Dairy is ready to install.',
  updateNow: 'Update Now',
  updatingApp: 'Updating App...',
  appUpToDate: 'App is up to date',
  currentVersionLabel: 'Installed Version',
  headerExpenses: 'Dairy Expenses',
  headerAddExpense: 'Add Expense',
  headerExpenseDetail: 'Expense Details',
  headerExpenseReports: 'P&L & Expense Reports',
  headerAnimals: 'Dairy Animals',
  feedLabel: 'Feed',
  medicineLabel: 'Medicine',
  otherExpenseLabel: 'Other',
  todayFeed: "Today's Feed",
  todayMedicine: "Today's Medicine",
  monthFeed: 'Month Feed',
  monthMedicine: 'Month Medicine',
  totalMonthExpenses: 'Month Expenses',
  supplierOutstanding: 'Supplier Due',
  addExpenseBtn: 'Add Expense',
  operatingSurplus: 'Operating Surplus',
  milkSalesRevenue: 'Milk Sales Revenue',
  paidStatus: 'Paid',
  unpaidStatus: 'Unpaid',
  exportExcelCsv: 'Export Excel (.csv)',
  animalsTitle: 'Dairy Animals',
  allowManagerExpenses: 'Allow Manager to Record Expenses',
};

const TE: MobileTranslations = {
  languageName: 'తెలుగు',
  switchLanguageTo: 'English',
  appTitle: 'మన డెయిరీ',
  tabHome: 'హోమ్',
  tabDelivery: 'డెలివరీ',
  tabCustomers: 'కస్టమర్లు',
  tabPayments: 'చెల్లింపులు',
  tabMore: 'మరిన్ని',
  headerDeliveries: 'రోజువారీ డెలివరీ',
  headerCustomers: 'కస్టమర్లు',
  headerPayments: 'నగదు చెల్లింపులు',
  headerMore: 'మరిన్ని',
  headerBilling: 'నెలవారీ బిల్లు',
  headerReports: 'నివేదికలు',
  headerSettings: 'సెట్టింగులు & భద్రత',
  headerCustomerDetails: 'కస్టమర్ వివరాలు',
  signInTitle: 'సిబ్బంది లాగిన్',
  signInSubtitle: 'మీ యజమాని లేదా మేనేజర్ ఖాతాతో లాగిన్ అవ్వండి.',
  usernameLabel: 'యూజర్ పేరు',
  passwordLabel: 'పాస్‌వర్డ్',
  signInButton: 'లాగిన్ అవ్వండి',
  signingIn: 'లాగిన్ అవుతోంది...',
  signOut: 'లాగౌట్',
  dashboardSubtitle: 'నేటి పాలు, అమ్మకాలు మరియు నగదు లెక్కలు',
  todaysMilk: 'నేటి మొత్తం పాలు',
  morningMilk: 'ఉదయం పాలు',
  eveningMilk: 'సాయంత్రం పాలు',
  todaysSales: 'నేటి అమ్మకం',
  todaysCash: 'నేటి నగదు',
  pendingDeliveries: 'వేయాల్సినవి',
  deliveredCount: 'వేసినవి',
  skippedCount: 'ఆపినవి',
  pendingCount: 'వేయాల్సినవి',
  activeCustomers: 'సక్రియ కస్టమర్లు',
  monthlyCollections: 'నెల వసూలు',
  monthlyOutstanding: 'బాకీ',
  quickActions: 'త్వరిత పనులు',
  recordMorning: 'ఉదయం డెలివరీ',
  recordEvening: 'సాయంత్రం డెలివరీ',
  viewCustomers: 'కస్టమర్లు',
  collectCash: 'నగదు వసూలు',
  morning: 'ఉదయం',
  evening: 'సాయంత్రం',
  selectAll: 'అన్నీ ఎంచుకోండి',
  deselectAll: 'అన్నీ తీసివేయండి',
  deliverLabel: 'పాలు వేయండి',
  skipLabel: 'ఈరోజు ఆపండి (0 ml)',
  selectedCustomers: 'ఎంచుకున్నవి',
  skippedCustomers: 'ఆపినవి',
  expectedMilk: 'మొత్తం పాలు',
  estimatedAmount: 'మొత్తం విలువ',
  confirmDeliveries: 'డెలివరీలు నిర్ధారించండి',
  confirmingDeliveries: 'సేవ్ అవుతోంది...',
  confirmBulkTitle: 'డెలివరీలను నిర్ధారించాలా?',
  confirmBulkMessage: 'ఎంచుకున్న కస్టమర్లకు పాలు వేసినట్లు మరియు తీసివేసిన వారికి ఆపినట్లు సేవ్ చేయాలా?',
  cancel: 'రద్దు చేయండి',
  confirm: 'నిర్ధారించండి',
  searchCustomersPlaceholder: 'కస్టమర్ పేరు లేదా ఫోన్ వెతకండి...',
  defaultLabel: 'రోజువారీ',
  rateLabel: 'ధర',
  monthLocked: 'నెల లాక్ అయింది',
  statusDelivered: 'వేశాము',
  statusSkipped: 'ఆపాము',
  statusPending: 'వేయాల్సి ఉంది',
  readOnlyManager: 'చూడటం మాత్రమే (మేనేజర్)',
  addCustomer: 'కొత్త కస్టమర్',
  recordCashPayment: 'నగదు చెల్లింపు నమోదు',
  generateBills: 'బిల్లులు తయారు చేయండి',
  appUpdates: 'యాప్ అప్‌డేట్‌లు',
  checkForUpdates: 'అప్‌డేట్ చూడండి',
  checkingUpdates: 'తనిఖీ చేస్తోంది...',
  updateAvailableTitle: 'కొత్త అప్‌డేట్ సిద్ధంగా ఉంది!',
  updateAvailableDesc: 'మన డెయిరీ కొత్త వెర్షన్ అందుబాటులో ఉంది.',
  updateNow: 'ఇప్పుడే అప్‌డేట్ చేయండి',
  updatingApp: 'అప్‌డేట్ అవుతోంది...',
  appUpToDate: 'మీ యాప్ తాజాగా ఉంది',
  currentVersionLabel: 'ప్రస్తుత వెర్షన్',
  headerExpenses: 'డెయిరీ ఖర్చులు (మేత & మందులు)',
  headerAddExpense: 'కొత్త ఖర్చు నమోదు',
  headerExpenseDetail: 'ఖర్చు వివరాలు',
  headerExpenseReports: 'లాభ నష్టాలు & ఖర్చు నివేదికలు',
  headerAnimals: 'పశువుల వివరాలు',
  feedLabel: 'పశుగ్రాసం / మేత',
  medicineLabel: 'మందులు / వైద్యం',
  otherExpenseLabel: 'ఇతర ఖర్చులు',
  todayFeed: 'నేటి మేత ఖర్చు',
  todayMedicine: 'నేటి మందుల ఖర్చు',
  monthFeed: 'నెల మేత ఖర్చు',
  monthMedicine: 'నెల మందుల ఖర్చు',
  totalMonthExpenses: 'మొత్తం నెల ఖర్చులు',
  supplierOutstanding: 'వ్యాపారుల బాకీ',
  addExpenseBtn: 'ఖర్చు నమోదు చేయండి',
  operatingSurplus: 'డెయిరీ మిగులు (అమ్మకాలు - ఖర్చులు)',
  milkSalesRevenue: 'పాల అమ్మకాల ఆదాయం',
  paidStatus: 'చెల్లించాము',
  unpaidStatus: 'బాకీ ఉంది',
  exportExcelCsv: 'ఎక్సెల్ (.csv) డౌన్‌లోడ్',
  animalsTitle: 'పశువుల రిజిస్టర్',
  allowManagerExpenses: 'మేనేజర్ ఖర్చులు నమోదు చేయడానికి అనుమతి',
};

export function getTranslations(lang: AppLanguage): MobileTranslations {
  return lang === 'te' ? TE : EN;
}
