import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

// 注：未启用 StrictMode —— Rapier 角色控制器等原生资源不适合开发态的双重挂载
ReactDOM.createRoot(document.getElementById('root')!).render(<App />);
