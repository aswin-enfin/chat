import { ChatProvider } from '@enfin/chat';
import '@enfin/chat/styles.css';
import './styles/echo-theme.css';
import RegisterModal from './components/RegisterModal';
import ChatShell from './components/ChatShell';

export default function App() {
  const userId = localStorage.getItem('userId');
  const userName = localStorage.getItem('userName');
  const serverUrl = import.meta.env.VITE_SERVER_URL || window.location.origin;
  const apiKey = import.meta.env.VITE_CHAT_API_KEY || 'chat_dev_key';

  if (!userId || !userName) {
    return (
      <RegisterModal
        serverUrl={serverUrl}
        apiKey={apiKey}
        onRegistered={(id, name) => {
          localStorage.setItem('userId', id);
          localStorage.setItem('userName', name);
          window.location.reload();
        }}
      />
    );
  }

  return (
    <ChatProvider
      config={{ apiKey }}
      userId={userId}
      userName={userName}
      serverUrl={serverUrl}
    >
      <ChatShell />
    </ChatProvider>
  );
}
