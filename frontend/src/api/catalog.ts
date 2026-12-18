import { z } from 'zod';
import { gameSchema } from './models';

export const genreLabels = new Map([
  ['abstract', 'Trừu tượng'],
  ['card', 'Bài'],
  ['dice', 'Xúc xắc'],
  ['tiles', 'Xếp ô'],
  ['family', 'Gia đình'],
  ['children', 'Trẻ em'],
  ['party', 'Tiệc nhóm'],
  ['co-op', 'Hợp tác'],
  ['strategy', 'Chiến thuật'],
  ['trivia', 'Đố vui'],
  ['bluffing', 'Đánh lừa'],
  ['deduction', 'Suy luận'],
  ['dexterity', 'Khéo léo'],
  ['word', 'Từ ngữ'],
]);

export const normalizeSearch = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/đ/g, 'd');

export const liveGameSchema = gameSchema.extend({
  genres: z.array(z.string()).transform((values) =>
    values
      .flatMap((value) => value.split(';'))
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean),
  ),
});

export const liveCatalogSchema = z.object({
  items: z.array(liveGameSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});

export const liveRecommendationSchema = z.object({
  items: z.array(liveGameSchema.extend({ reason: z.string() })).max(5),
});
