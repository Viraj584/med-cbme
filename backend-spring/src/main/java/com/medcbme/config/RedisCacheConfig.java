package com.medcbme.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.medcbme.model.Dtos.CohortSummaryResponse;
import org.springframework.cache.annotation.EnableCaching;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.cache.RedisCacheConfiguration;
import org.springframework.data.redis.cache.RedisCacheManager;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.serializer.GenericJackson2JsonRedisSerializer;
import org.springframework.data.redis.serializer.Jackson2JsonRedisSerializer;
import org.springframework.data.redis.serializer.RedisSerializationContext;
import org.springframework.data.redis.serializer.StringRedisSerializer;

import java.time.Duration;
import java.util.Map;

@Configuration
@EnableCaching
public class RedisCacheConfig {

    public static final String COHORT_SUMMARY_CACHE = "cohortSummary";
    public static final String FACULTY_PUBKEYS_CACHE = "facultyPubKeys";

    @Bean
    public RedisCacheManager cacheManager(RedisConnectionFactory connectionFactory) {
        ObjectMapper redisObjectMapper = new ObjectMapper();
        redisObjectMapper.registerModule(new JavaTimeModule());
        redisObjectMapper.disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);

        var keyPair = RedisSerializationContext.SerializationPair.fromSerializer(new StringRedisSerializer());
        var genericJsonSerializer = new GenericJackson2JsonRedisSerializer(redisObjectMapper);
        var cohortSerializer = new Jackson2JsonRedisSerializer<>(redisObjectMapper, CohortSummaryResponse.class);

        RedisCacheConfiguration defaultConfig = RedisCacheConfiguration.defaultCacheConfig()
                .entryTtl(Duration.ofSeconds(60))
                .disableCachingNullValues()
                .serializeKeysWith(keyPair)
                .serializeValuesWith(RedisSerializationContext.SerializationPair.fromSerializer(genericJsonSerializer));

        RedisCacheConfiguration cohortConfig = RedisCacheConfiguration.defaultCacheConfig()
                .entryTtl(Duration.ofSeconds(60))
                .disableCachingNullValues()
                .computePrefixWith(cacheName -> "medcbme:admin:cohort:")
                .serializeKeysWith(keyPair)
                .serializeValuesWith(RedisSerializationContext.SerializationPair.fromSerializer(cohortSerializer));

        RedisCacheConfiguration facultyPubKeysConfig = RedisCacheConfiguration.defaultCacheConfig()
                .entryTtl(Duration.ofSeconds(3600))
                .disableCachingNullValues()
                .computePrefixWith(cacheName -> "medcbme:faculty:pubkey:")
                .serializeKeysWith(keyPair)
                .serializeValuesWith(RedisSerializationContext.SerializationPair.fromSerializer(genericJsonSerializer));

        Map<String, RedisCacheConfiguration> cacheConfigurations = Map.of(
                COHORT_SUMMARY_CACHE, cohortConfig,
                FACULTY_PUBKEYS_CACHE, facultyPubKeysConfig
        );

        return RedisCacheManager.builder(connectionFactory)
                .cacheDefaults(defaultConfig)
                .withInitialCacheConfigurations(cacheConfigurations)
                .build();
    }
}
