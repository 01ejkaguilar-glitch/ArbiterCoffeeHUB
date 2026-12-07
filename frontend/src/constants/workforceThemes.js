/**
 * Shared theme tokens for Workforce components.
 * Import DEFAULT_THEME (barista) or KITCHEN_THEME instead of copy-pasting.
 */

import { FaUtensils, FaCookieBite, FaSnowflake, FaBox, FaSprayCan, FaPencilAlt } from 'react-icons/fa';

export const DEFAULT_THEME = {
  primary: '#006837',
  gradient: 'linear-gradient(135deg, #006837 0%, #009245 100%)',
  tint: '#E8F5E9',
  tintBorder: '#A5D6A7',
  dark: '#1A1A1A',
};

export const KITCHEN_THEME = {
  primary: '#006837',
  gradient: 'linear-gradient(135deg, #006837 0%, #009245 100%)',
  tint: '#E8F5E9',
  tintBorder: '#A5D6A7',
  dark: '#1A1A1A',
};

export const KITCHEN_INVENTORY_TYPES = [
  { key: 'kitchen',    label: 'Kitchen',     icon: FaUtensils  },
  { key: 'baking',     label: 'Baking',      icon: FaCookieBite },
  { key: 'deli',       label: 'Deli Frozen', icon: FaSnowflake },
  { key: 'packaging',  label: 'Packaging',   icon: FaBox       },
  { key: 'cleaning',   label: 'Cleaning',    icon: FaSprayCan  },
  { key: 'stationery', label: 'Stationery',  icon: FaPencilAlt },
];
