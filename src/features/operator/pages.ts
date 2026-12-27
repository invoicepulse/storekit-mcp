import { OperatorError, type Operations } from './operation';

const todo = async (): Promise<never> => {
  throw new OperatorError('Not built yet.');
};

export const pagesOperations: Operations<
  | 'list_pages'
  | 'get_page'
  | 'create_page'
  | 'update_page'
  | 'delete_page'
> = {
  list_pages: todo,
  get_page: todo,
  create_page: todo,
  update_page: todo,
  delete_page: todo,
};
