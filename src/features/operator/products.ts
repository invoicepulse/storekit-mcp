import { OperatorError, type Operations } from './operation';

const todo = async (): Promise<never> => {
  throw new OperatorError('Not built yet.');
};

export const productsOperations: Operations<
  | 'get_product'
  | 'create_product'
  | 'update_product'
  | 'delete_product'
> = {
  get_product: todo,
  create_product: todo,
  update_product: todo,
  delete_product: todo,
};
