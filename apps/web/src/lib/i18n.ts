export type AppLanguage = 'en' | 'te';

export interface DairyTranslations {
  languageLabel: string;
  switchLanguageTo: string;
  appTitle: string;
  navHome: string;
  navDelivery: string;
  navCustomers: string;
  navPayments: string;
  navMore: string;
  navMorning: string;
  navEvening: string;
  navBilling: string;
  navReports: string;
  navSettings: string;
  signInTitle: string;
  signInSubtitle: string;
  username: string;
  password: string;
  showPassword: string;
  hidePassword: string;
  signInButton: string;
  signingIn: string;
  signOut: string;
  confirmSignOut: string;
  cancel: string;
  confirm: string;
  dashboardTitle: string;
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
  recordMorningDelivery: string;
  recordEveningDelivery: string;
  viewCustomers: string;
  collectCash: string;
  refresh: string;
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
  confirmBulkDescription: string;
  searchCustomersPlaceholder: string;
  defaultLabel: string;
  rateLabel: string;
  monthLocked: string;
  statusDelivered: string;
  statusSkipped: string;
  statusPending: string;
  customersTitle: string;
  addCustomer: string;
  activeBadge: string;
  pausedBadge: string;
  readOnlyManager: string;
  monthlyBillingTitle: string;
  generateBills: string;
  finalizeBill: string;
  advanceLabel: string;
  outstandingLabel: string;
  cashPaymentsTitle: string;
  recordCashPayment: string;
  reportsTitle: string;
  settingsTitle: string;
  offlineBanner: string;
}

const EN: DairyTranslations = {
  languageLabel: 'English',
  switchLanguageTo: 'తెలుగు',
  appTitle: 'My Dairy',
  navHome: 'Home',
  navDelivery: 'Delivery',
  navCustomers: 'Customers',
  navPayments: 'Payments',
  navMore: 'More',
  navMorning: 'Morning Delivery',
  navEvening: 'Evening Delivery',
  navBilling: 'Monthly Billing',
  navReports: 'Reports',
  navSettings: 'Settings',
  signInTitle: 'Sign In to My Dairy',
  signInSubtitle: 'Enter your Owner or Manager credentials to continue.',
  username: 'Username',
  password: 'Password',
  showPassword: 'Show password',
  hidePassword: 'Hide password',
  signInButton: 'Sign In',
  signingIn: 'Signing in...',
  signOut: 'Sign Out',
  confirmSignOut: 'Sign out of My Dairy on this device?',
  cancel: 'Cancel',
  confirm: 'Confirm',
  dashboardTitle: 'My Dairy Dashboard',
  todaysMilk: "Today's Milk",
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
  recordMorningDelivery: 'Record Morning Delivery',
  recordEveningDelivery: 'Record Evening Delivery',
  viewCustomers: 'View Customers',
  collectCash: 'Collect Cash',
  refresh: 'Refresh',
  morning: 'Morning',
  evening: 'Evening',
  selectAll: 'Select All',
  deselectAll: 'Deselect All',
  deliverLabel: 'Deliver',
  skipLabel: 'Skip (0 ml)',
  selectedCustomers: 'Selected (Deliver)',
  skippedCustomers: 'Skipped',
  expectedMilk: 'Expected Milk',
  estimatedAmount: 'Estimated Sales',
  confirmDeliveries: 'Confirm Deliveries',
  confirmingDeliveries: 'Saving Route...',
  confirmBulkTitle: 'Confirm Bulk Deliveries?',
  confirmBulkDescription: 'Submit all selected (Deliver) and unselected (Skip) customers in one update.',
  searchCustomersPlaceholder: 'Search customer name or phone...',
  defaultLabel: 'Default',
  rateLabel: 'Rate',
  monthLocked: 'Month Locked',
  statusDelivered: 'DELIVERED',
  statusSkipped: 'SKIPPED',
  statusPending: 'PENDING',
  customersTitle: 'Customers',
  addCustomer: 'Add Customer',
  activeBadge: 'ACTIVE',
  pausedBadge: 'PAUSED',
  readOnlyManager: 'Read-Only (Manager)',
  monthlyBillingTitle: 'Monthly Billing',
  generateBills: 'Generate / Refresh Bills',
  finalizeBill: 'Finalize',
  advanceLabel: 'Advance',
  outstandingLabel: 'Outstanding',
  cashPaymentsTitle: 'Cash Payments',
  recordCashPayment: 'Record Cash Payment',
  reportsTitle: 'Reports',
  settingsTitle: 'Settings & Security',
  offlineBanner: 'Offline mode — showing cached read-only data. Saving requires internet.',
};

const TE: DairyTranslations = {
  languageLabel: 'తెలుగు',
  switchLanguageTo: 'English',
  appTitle: 'మన డెయిరీ',
  navHome: 'హోమ్',
  navDelivery: 'డెలివరీ',
  navCustomers: 'కస్టమర్లు',
  navPayments: 'చెల్లింపులు',
  navMore: 'మరిన్ని',
  navMorning: 'ఉదయం డెలివరీ',
  navEvening: 'సాయంత్రం డెలివరీ',
  navBilling: 'నెలవారీ బిల్లు',
  navReports: 'నివేదికలు',
  navSettings: 'సెట్టింగులు',
  signInTitle: 'సిబ్బంది లాగిన్',
  signInSubtitle: 'మీ యజమాని లేదా మేనేజర్ వివరాలతో లాగిన్ అవ్వండి.',
  username: 'యూజర్ పేరు',
  password: 'పాస్‌వర్డ్',
  showPassword: 'పాస్‌వర్డ్ చూపించు',
  hidePassword: 'పాస్‌వర్డ్ దాచు',
  signInButton: 'లాగిన్ అవ్వండి',
  signingIn: 'లాగిన్ అవుతోంది...',
  signOut: 'లాగౌట్',
  confirmSignOut: 'ఈ ఫోన్ నుండి లాగౌట్ చేయాలా?',
  cancel: 'రద్దు చేయండి',
  confirm: 'నిర్ధారించండి',
  dashboardTitle: 'మన డెయిరీ డాష్‌బోర్డ్',
  todaysMilk: 'నేటి మొత్తం పాలు',
  morningMilk: 'ఉదయం పాలు',
  eveningMilk: 'సాయంత్రం పాలు',
  todaysSales: 'నేటి అమ్మకం',
  todaysCash: 'నేటి నగదు వసూలు',
  pendingDeliveries: 'బాకీ డెలివరీలు',
  deliveredCount: 'వేసినవి',
  skippedCount: 'ఆపినవి',
  pendingCount: 'వేయాల్సినవి',
  activeCustomers: 'సక్రియ కస్టమర్లు',
  monthlyCollections: 'నెల వసూలు',
  monthlyOutstanding: 'నెల బాకీ',
  quickActions: 'త్వరిత పనులు',
  recordMorningDelivery: 'ఉదయం పాలు నమోదు',
  recordEveningDelivery: 'సాయంత్రం పాలు నమోదు',
  viewCustomers: 'కస్టమర్లను చూడండి',
  collectCash: 'నగదు వసూలు చేయండి',
  refresh: 'రిఫ్రెష్',
  morning: 'ఉదయం',
  evening: 'సాయంత్రం',
  selectAll: 'అన్నీ ఎంచుకోండి',
  deselectAll: 'అన్నీ తీసివేయండి',
  deliverLabel: 'పాలు వేయండి',
  skipLabel: 'ఈరోజు ఆపండి (0 ml)',
  selectedCustomers: 'ఎంచుకున్నవి (పాలు)',
  skippedCustomers: 'ఆపినవి',
  expectedMilk: 'మొత్తం పాలు',
  estimatedAmount: 'మొత్తం విలువ',
  confirmDeliveries: 'డెలివరీలు నిర్ధారించండి',
  confirmingDeliveries: 'సేవ్ అవుతోంది...',
  confirmBulkTitle: 'డెలివరీలను నిర్ధారించాలా?',
  confirmBulkDescription: 'ఎంచుకున్న కస్టమర్లకు పాలు వేసినట్లు మరియు తీసివేసిన వారికి ఆపినట్లు ఒకేసారి నమోదు అవుతుంది.',
  searchCustomersPlaceholder: 'కస్టమర్ పేరు లేదా ఫోన్ నంబర్ వెతకండి...',
  defaultLabel: 'రోజువారీ',
  rateLabel: 'ధర',
  monthLocked: 'నెల లాక్ అయింది',
  statusDelivered: 'వేశాము',
  statusSkipped: 'ఆపాము',
  statusPending: 'వేయాల్సి ఉంది',
  customersTitle: 'కస్టమర్లు',
  addCustomer: 'కొత్త కస్టమర్',
  activeBadge: 'సక్రియం',
  pausedBadge: 'ఆపబడింది',
  readOnlyManager: 'చూడటం మాత్రమే (మేనేజర్)',
  monthlyBillingTitle: 'నెలవారీ బిల్లు',
  generateBills: 'బిల్లులు తయారు చేయండి',
  finalizeBill: 'ఖరారు చేయండి',
  advanceLabel: 'ముందస్తు జమ',
  outstandingLabel: 'బాకీ',
  cashPaymentsTitle: 'నగదు చెల్లింపులు',
  recordCashPayment: 'నగదు చెల్లింపు నమోదు',
  reportsTitle: 'నివేదికలు',
  settingsTitle: 'సెట్టింగులు & భద్రత',
  offlineBanner: 'ఆఫ్‌లైన్ మోడ్ — పాత సమాచారం చూపిస్తోంది. సేవ్ చేయడానికి ఇంటర్నెట్ అవసరం.',
};

export function getTranslations(lang: AppLanguage): DairyTranslations {
  return lang === 'te' ? TE : EN;
}
