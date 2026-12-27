import type { OperationName } from './contract';
import { categoriesOperations } from './categories';
import { imagesOperations } from './images';
import { menusOperations } from './menus';
import type { Operations } from './operation';
import { ordersOperations } from './orders';
import { pagesOperations } from './pages';
import { productsOperations } from './products';
import { settingsOperations } from './settings';
import { shippingOperations } from './shipping';

/** Everything OperatorService can run. A name in the contract with no code here is a type error. */
export const operations: Operations<OperationName> = {
  ...productsOperations,
  ...imagesOperations,
  ...categoriesOperations,
  ...pagesOperations,
  ...menusOperations,
  ...settingsOperations,
  ...shippingOperations,
  ...ordersOperations,
};
