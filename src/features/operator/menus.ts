import { OperatorError, type Operations } from './operation';

const todo = async (): Promise<never> => {
  throw new OperatorError('Not built yet.');
};

export const menusOperations: Operations<
  | 'get_menus'
  | 'add_menu_item'
  | 'update_menu_item'
  | 'remove_menu_item'
> = {
  get_menus: todo,
  add_menu_item: todo,
  update_menu_item: todo,
  remove_menu_item: todo,
};
