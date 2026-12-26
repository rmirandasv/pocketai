/**
 * @format
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import App from '../App';

test('renders correctly', async () => {
  let tree: ReactTestRenderer.ReactTestRenderer | undefined;

  // act() asincrono: el provider arranca refresh() al montar, que resuelve en
  // microtasks y actualiza el estado. Sin esperarlo, ese setState cae fuera
  // de act() y React lo avisa por consola despues del teardown.
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(<App />);
  });

  await ReactTestRenderer.act(async () => {
    tree?.unmount();
  });
});
