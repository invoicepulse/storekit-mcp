import { OperatorError, type Operations } from './operation';

const todo = async (): Promise<never> => {
  throw new OperatorError('Not built yet.');
};

export const settingsOperations: Operations<
  | 'get_store_settings'
  | 'update_store_settings'
> = {
  get_store_settings: todo,
  update_store_settings: todo,
};
