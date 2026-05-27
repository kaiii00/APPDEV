import { useState, useEffect } from 'react';
import SockJS from 'sockjs-client';
import { Client } from '@stomp/stompjs';

const WebSocketClient = () => {
    const [message, setMessage] = useState([]);

    useEffect(() => {
        const client = new Client({
            webSocketFactory: () => new SockJS('http://localhost:8080/ws'),
            onConnect: () => {
                client.subscribe("/topic/channel1", (message) => {
                    const body = JSON.parse(message.body);
                    setMessage((prevMessages) => [...prevMessages, body]);
                });
            },
        });

        client.activate();

        return () => {
            client.deactivate();
        };
    }, []);

    return (
        <div>
            {message.length === 0 ? (
                <p>No messages...</p>
            ) : (
                message.map((m, i) => (
                    <p key={i}>{m.content}</p>
                ))
            )}
        </div>
    );
};

export default WebSocketClient;