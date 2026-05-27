package com.jas.ws.dto;


public class Message {

    private String content;
    private String sender;
    private String senderAvatar;
    private String type;
    private String timestamp;
    private String mediaUrl;
    private String mediaType;
    private String fileName;
    private String fileSize;

    private String  chunkId;
    private Integer chunkIndex;

    private Integer chunkTotal;

    private String  data;

    private String msgId;

    public Message() {}

    public String  getContent()                         { return content; }
    public void    setContent(String content)           { this.content = content; }

    public String  getSender()                          { return sender; }
    public void    setSender(String sender)             { this.sender = sender; }

    public String  getSenderAvatar()                    { return senderAvatar; }
    public void    setSenderAvatar(String senderAvatar) { this.senderAvatar = senderAvatar; }

    public String  getType()                            { return type; }
    public void    setType(String type)                 { this.type = type; }

    public String  getTimestamp()                       { return timestamp; }
    public void    setTimestamp(String timestamp)       { this.timestamp = timestamp; }

    public String  getMediaUrl()                        { return mediaUrl; }
    public void    setMediaUrl(String mediaUrl)         { this.mediaUrl = mediaUrl; }

    public String  getMediaType()                       { return mediaType; }
    public void    setMediaType(String mediaType)       { this.mediaType = mediaType; }

    public String  getFileName()                        { return fileName; }
    public void    setFileName(String fileName)         { this.fileName = fileName; }

    public String  getFileSize()                        { return fileSize; }
    public void    setFileSize(String fileSize)         { this.fileSize = fileSize; }

    public String  getChunkId()                         { return chunkId; }
    public void    setChunkId(String chunkId)           { this.chunkId = chunkId; }

    public Integer getChunkIndex()                      { return chunkIndex; }
    public void    setChunkIndex(Integer chunkIndex)    { this.chunkIndex = chunkIndex; }

    public Integer getChunkTotal()                      { return chunkTotal; }
    public void    setChunkTotal(Integer chunkTotal)    { this.chunkTotal = chunkTotal; }

    public String  getData()                            { return data; }
    public void    setData(String data)                 { this.data = data; }

    public String  getMsgId()                           { return msgId; }
    public void    setMsgId(String msgId)               { this.msgId = msgId; }
}