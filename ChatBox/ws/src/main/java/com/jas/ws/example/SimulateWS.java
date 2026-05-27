package com.jas.ws.example;

import java.util.Scanner;

import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

import com.jas.ws.dto.Message;

@Component
@ConditionalOnProperty(name = "ws.simulator.enabled", havingValue = "true")
public class SimulateWS implements CommandLineRunner {

    private final SimpMessagingTemplate messagingTemplate;

    public SimulateWS(SimpMessagingTemplate messagingTemplate) {
        this.messagingTemplate = messagingTemplate;
    }

    @Override
    public void run(String... args) {
        Scanner sc = new Scanner(System.in);
        System.out.println("WebSocket Simulator***************");
        System.out.println("Type a message and press Enter to sent...");

        while (sc.hasNextLine()) {
            String input = sc.nextLine().trim();
            if (input.isBlank())
                continue;

            Message msg = new Message();
            msg.setContent(input);
            msg.setSender("SERVER");
            msg.setType("CHAT");

            messagingTemplate.convertAndSend("/topic/channel1", msg);

            System.out.println("****** server sent a message: " + input);
        }
    }

}
