import React from 'react';
import { act, render, screen, fireEvent } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import ImageFormConfig from '../../components/ImageFormConfig';
import { useSelectionStore } from '../store/selectionStore';
import routes from '../../config/imageRoutes.json';
import models from '../../config/imageModels.json';

vi.mock('idb-keyval', () => ({ get: vi.fn(), set: vi.fn(), del: vi.fn() }));
vi.mock('../hooks/useImageRouteCatalog', () => ({ useImageRouteCatalog: () => routes }));
vi.mock('../hooks/useImageModelCatalog', () => ({ useImageModelCatalog: () => models }));

it('updates the canvas price, layer availability and animation fields when switching routes', () => {
  useSelectionStore.setState({imageModel:'nano-banana-3', imageLine:'directapi', imageSize:'2k', quantity:1,
    referenceImages:[{type:'url',id:'ref',src:'data:image/png;base64,YQ=='}]});
  render(<ImageFormConfig />);
  expect(screen.getByText(/单张 6.0 点/)).toBeTruthy();
  fireEvent.click(screen.getByLabelText(/分层输出/));
  expect(screen.getByText(/单张 9.0 点/)).toBeTruthy();
  act(() => useSelectionStore.setState({imageSize:'8k'}));
  expect((screen.getByLabelText(/分层输出/) as HTMLInputElement).disabled).toBe(true);
  expect(screen.getByText(/单张 10.0 点/)).toBeTruthy();
  act(() => useSelectionStore.setState({imageModel:'gpt-image-2.6-sunburst', imageLine:'稳定线路', imageSize:'4k'}));
  expect(screen.queryByLabelText(/分层输出/)).toBeNull();
  expect(screen.getByText(/单张 6.0 点/)).toBeTruthy();
  act(() => useSelectionStore.setState({imageLine:'动态图片'}));
  expect(screen.getByLabelText('帧数')).toBeTruthy();
  expect(screen.getByText(/单张 2.0 点/)).toBeTruthy();
  expect(useSelectionStore.getState().imageSize).toBe('1k');
});
