package com.jas.ws.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.web.socket.config.annotation.*;
import org.springframework.web.socket.server.standard.ServletServerContainerFactoryBean;

@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    @Override
    public void configureMessageBroker(MessageBrokerRegistry config) {
        config.enableSimpleBroker("/topic");
        config.setApplicationDestinationPrefixes("/app");
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint("/ws")
                .setAllowedOriginPatterns(
                    "http://localhost:5173",
                    "http://localhost:3000",
                    "http://localhost:*",
                    "http://127.0.0.1:*"
                )
                .withSockJS()
                // Important for Chrome Incognito / third-party-cookie-blocking:
                // The frontend runs on :5173/:5174 while the WS server is :8080, so cookies become "third-party".
                // SockJS defaults to requiring a session cookie (JSESSIONID) which may be blocked, preventing connect.
                .setSessionCookieNeeded(false)
                .setHttpMessageCacheSize(10_000)
                .setDisconnectDelay(30_000);
    }

    @Bean
    public ServletServerContainerFactoryBean createWebSocketContainer() {
        ServletServerContainerFactoryBean bean = new ServletServerContainerFactoryBean();
        bean.setMaxTextMessageBufferSize(10 * 1024 * 1024);
        bean.setMaxBinaryMessageBufferSize(10 * 1024 * 1024);
        bean.setMaxSessionIdleTimeout(0L);
        return bean;
    }

    @Override
    public void configureWebSocketTransport(WebSocketTransportRegistration reg) {
        reg.setMessageSizeLimit(10 * 1024 * 1024);
        reg.setSendBufferSizeLimit(20 * 1024 * 1024);
        reg.setSendTimeLimit(60_000);
    }
}
