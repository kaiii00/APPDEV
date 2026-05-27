package com.jas.ws.controller;

import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.SendTo;
import org.springframework.stereotype.Controller;
import com.jas.ws.dto.Message;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;

@Controller
public class ChatController {

    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("HH:mm");

    @MessageMapping("/chat")
    @SendTo("/topic/channel1")
    public Message handleMessage(Message message) {
        if ("CHUNK".equals(message.getType())) {
            return message;
        }
        message.setTimestamp(LocalDateTime.now().format(TIME_FMT));
        return message;
    }
}