import './styles.css';
import { App } from './app';

const app = new App();
(window as unknown as { __OMSK__?: unknown }).__OMSK__ = app.debug();
void app.boot();
