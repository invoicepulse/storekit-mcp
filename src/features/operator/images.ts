import { OperatorError, type Operations } from './operation';

const todo = async (): Promise<never> => {
  throw new OperatorError('Not built yet.');
};

export const imagesOperations: Operations<
  | 'list_media'
  | 'upload_media'
  | 'delete_media'
  | 'add_product_image'
  | 'update_product_image'
  | 'remove_product_image'
> = {
  list_media: todo,
  upload_media: todo,
  delete_media: todo,
  add_product_image: todo,
  update_product_image: todo,
  remove_product_image: todo,
};
