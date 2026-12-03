import {
  BarChart3,
  Grid2x2,
  Home,
  IndianRupee,
  LayoutDashboard,
  Milk,
  Moon,
  ReceiptText,
  Settings,
  Sun,
  Users,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  label: string;
  shortLabel: string;
  to: string;
  icon: LucideIcon;
  matchPrefixes?: string[];
}

export const NAV_ITEMS: NavItem[] = [
  {
    label: 'Dashboard',
    shortLabel: 'Home',
    to: '/',
    icon: LayoutDashboard,
  },
  {
    label: 'Customers',
    shortLabel: 'Customers',
    to: '/customers',
    icon: Users,
  },
  {
    label: 'Morning Delivery',
    shortLabel: 'Morning',
    to: '/delivery/morning',
    icon: Sun,
  },
  {
    label: 'Evening Delivery',
    shortLabel: 'Evening',
    to: '/delivery/evening',
    icon: Moon,
  },
  {
    label: 'Monthly Billing',
    shortLabel: 'Billing',
    to: '/billing',
    icon: ReceiptText,
  },
  {
    label: 'Cash Payments',
    shortLabel: 'Payments',
    to: '/payments',
    icon: IndianRupee,
  },
  {
    label: 'Reports',
    shortLabel: 'Reports',
    to: '/reports',
    icon: BarChart3,
  },
  {
    label: 'Settings',
    shortLabel: 'Settings',
    to: '/settings',
    icon: Settings,
  },
];

export const MOBILE_TABS: NavItem[] = [
  {
    label: 'Home',
    shortLabel: 'Home',
    to: '/',
    icon: Home,
  },
  {
    label: 'Delivery',
    shortLabel: 'Delivery',
    to: '/delivery/morning',
    icon: Milk,
    matchPrefixes: ['/delivery'],
  },
  {
    label: 'Customers',
    shortLabel: 'Customers',
    to: '/customers',
    icon: Users,
    matchPrefixes: ['/customers'],
  },
  {
    label: 'Payments',
    shortLabel: 'Payments',
    to: '/payments',
    icon: IndianRupee,
    matchPrefixes: ['/payments'],
  },
  {
    label: 'More',
    shortLabel: 'More',
    to: '/more',
    icon: Grid2x2,
    matchPrefixes: ['/more', '/billing', '/reports', '/settings'],
  },
];
