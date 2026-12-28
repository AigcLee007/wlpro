import { describe, expect, it } from 'vitest';
import imageModelCatalog from '../../config/imageModels.json';
import imageRouteCatalog from '../../config/imageRoutes.json';
import {
  getGptImageQualityOptions,
  isGptImageModel,
} from '../config/imageModels';

const SUNBURST_MODEL_ID = 'gpt-image-2.5-sunburst';

describe('gpt-image-2.5-sunburst catalog', () => {
  it('defines the model with all supported sizes', () => {
    const model = imageModelCatalog.models.find((item) => item.id === SUNBURST_MODEL_ID);

    expect(model).toMatchObject({
      id: SUNBURST_MODEL_ID,
      requestModel: SUNBURST_MODEL_ID,
      modelFamily: SUNBURST_MODEL_ID,
      routeFamily: SUNBURST_MODEL_ID,
      defaultSize: '2k',
      sizeOptions: ['1k', '2k', '4k'],
    });
  });

  it('uses the seven production routes in order', () => {
    const routes = imageRouteCatalog.routes.filter(route => route.modelFamily === SUNBURST_MODEL_ID);
    expect(routes.map(route => route.sizeOverrides?.['2k']?.pointCost)).toEqual([10, 4.5, 3.5, 3.5, 4.5, 2.5, 3.5]);
    expect(routes.find(route => route.isDefaultRoute)?.line).toBe('原生4K');
  });
});

describe('GPT image quality options', () => {
  it('recognizes both GPT image model IDs', () => {
    expect(isGptImageModel('gpt-image-2')).toBe(true);
    expect(isGptImageModel(SUNBURST_MODEL_ID)).toBe(true);
    expect(isGptImageModel('nano-banana-pro')).toBe(false);
  });

  it('limits sunburst line1 to the four supported quality values', () => {
    expect(getGptImageQualityOptions(SUNBURST_MODEL_ID, 'line1')).toEqual([
      'auto',
      'low',
      'medium',
      'high',
    ]);
  });

  it('exposes xhigh and max on sunburst lines 2 and 3', () => {
    expect(getGptImageQualityOptions(SUNBURST_MODEL_ID, 'line2')).toEqual([
      'auto',
      'low',
      'medium',
      'high',
      'xhigh',
      'max',
    ]);
    expect(getGptImageQualityOptions(SUNBURST_MODEL_ID, 'line3')).toEqual([
      'auto',
      'low',
      'medium',
      'high',
      'xhigh',
      'max',
    ]);
  });
});
