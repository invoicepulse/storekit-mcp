import { OperatorError, type Operations } from './operation';

const todo = async (): Promise<never> => {
  throw new OperatorError('Not built yet.');
};

export const shippingOperations: Operations<
  | 'get_shipping'
  | 'update_shipping'
  | 'create_shipping_zone'
  | 'update_shipping_zone'
  | 'delete_shipping_zone'
  | 'save_shipping_rate'
  | 'delete_shipping_rate'
> = {
  get_shipping: todo,
  update_shipping: todo,
  create_shipping_zone: todo,
  update_shipping_zone: todo,
  delete_shipping_zone: todo,
  save_shipping_rate: todo,
  delete_shipping_rate: todo,
};
