/** A picture is the element of an `[image]` code in the editor */
export const PICTURE = 'img[data-shortcode="image"]';

export const isPicture = (node: Element): boolean => node.matches(PICTURE);
