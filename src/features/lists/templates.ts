import type { BasketItem } from '../../types';

export interface SavedList {
  id: string;
  name: string;
  budget: number;
  items: BasketItem[];
  createdAt: string;
}

export interface StarterListTemplate {
  name: string;
  budget: number;
  description: string;
  itemIds: string[];
}

export const CHECKED_ITEMS_STORAGE_KEY = 'chuse_checked_list_items';
export const SAVED_LISTS_STORAGE_KEY = 'sa_saved_shopping_lists';

export const STARTER_TEMPLATES: StarterListTemplate[] = [
  {
    name: 'Monthly Staples',
    budget: 650,
    description: 'Maize meal, rice, sunflower oil, sugar, cake flour & fresh milk',
    itemIds: [
      'prod-maize-iwisa-5kg',
      'prod-rice-tastic-2kg',
      'prod-oil-sunfoil-2l',
      'prod-sugar-huletts-25kg',
      'prod-flour-snowflake-25kg',
      'prod-milk-clover-2l',
    ],
  },
  {
    name: 'Weekend Braai',
    budget: 450,
    description: 'Traditional boerewors, mixed chicken, Sasko bread & Coca-Cola',
    itemIds: [
      'prod-meat-boerewors-championship',
      'prod-meat-chicken-rainbow-2kg',
      'prod-bread-sasko-white',
      'prod-soda-coke-nosugar-2l',
    ],
  },
  {
    name: 'Quick Dairy & Bread Run',
    budget: 220,
    description: 'Clover milk 2L, Albany bread, 18 extra large eggs & butter',
    itemIds: [
      'prod-milk-clover-2l',
      'prod-bread-albany-white',
      'prod-eggs-nulaid-18',
      'prod-butter-kerrygold',
    ],
  },
];
