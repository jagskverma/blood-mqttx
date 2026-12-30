INSERT INTO ConnectionEntity (id,client_id,name,host,port,connectTimeout,reconnect,ssl,mqttVersion,unreadMessageCount,ca,cert,key,reconnectPeriod) VALUES ('trial','desk','Sounding lab','127.0.0.1',28873,10,1,0,'3.1.1',0,'','','',1000);
INSERT INTO SubscriptionEntity (id,topic,qos,color,connection_id) VALUES ('watch','plant/#','1','#42b983','trial');
