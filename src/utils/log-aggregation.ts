/**
 * Centralized Log Aggregation Support
 * Supports Loki, ELK Stack, and CloudWatch
 */

import winston from 'winston';
import { logger } from './logger.js';

export type AggregationType = 'loki' | 'elasticsearch' | 'cloudwatch' | 'none';

export interface AggregationConfig {
  type: AggregationType;
  enabled: boolean;
  endpoint?: string;
  credentials?: {
    username?: string;
    password?: string;
    accessKeyId?: string;
    secretAccessKey?: string;
    region?: string;
  };
  index?: string; // For Elasticsearch
  stream?: string; // For CloudWatch
  labels?: Record<string, string>; // For Loki
}

/**
 * Get aggregation configuration from environment variables
 */
export function getAggregationConfig(): AggregationConfig {
  const type = (process.env.LOG_AGGREGATION_TYPE || 'none').toLowerCase() as AggregationType;
  
  if (type === 'none' || !process.env.LOG_AGGREGATION_ENABLED || process.env.LOG_AGGREGATION_ENABLED !== 'true') {
    return { type: 'none', enabled: false };
  }

  const config: AggregationConfig = {
    type,
    enabled: true,
    endpoint: process.env.LOG_AGGREGATION_ENDPOINT,
  };

  // Loki configuration
  if (type === 'loki') {
    config.labels = {
      service: process.env.SERVICE_NAME || 'api-server',
      environment: process.env.NODE_ENV || 'development',
      ...(process.env.LOG_AGGREGATION_LABELS ? JSON.parse(process.env.LOG_AGGREGATION_LABELS) : {}),
    };
  }

  // Elasticsearch configuration
  if (type === 'elasticsearch') {
    config.index = process.env.LOG_AGGREGATION_INDEX || 'logs-api-server';
    if (process.env.LOG_AGGREGATION_USERNAME && process.env.LOG_AGGREGATION_PASSWORD) {
      config.credentials = {
        username: process.env.LOG_AGGREGATION_USERNAME,
        password: process.env.LOG_AGGREGATION_PASSWORD,
      };
    }
  }

  // CloudWatch configuration
  if (type === 'cloudwatch') {
    config.stream = process.env.LOG_AGGREGATION_STREAM || 'api-server';
    config.credentials = {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID || process.env.LOG_AGGREGATION_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || process.env.LOG_AGGREGATION_SECRET_ACCESS_KEY,
      region: process.env.AWS_REGION || process.env.LOG_AGGREGATION_REGION || 'us-east-1',
    };
  }

  return config;
}

/**
 * Create Winston transport for centralized aggregation
 */
export function createAggregationTransport(config: AggregationConfig): winston.transport | null {
  if (!config.enabled || config.type === 'none') {
    return null;
  }

  try {
    switch (config.type) {
      case 'loki':
        return createLokiTransport(config);
      case 'elasticsearch':
        return createElasticsearchTransport(config);
      case 'cloudwatch':
        return createCloudWatchTransport(config);
      default:
        logger.warn(`Unknown aggregation type: ${config.type}`);
        return null;
    }
  } catch (error: any) {
    logger.error('Failed to create aggregation transport', { error: error.message, type: config.type });
    return null;
  }
}

/**
 * Create Loki transport (requires winston-loki package)
 * Note: This is a placeholder - install winston-loki for full support
 */
function createLokiTransport(config: AggregationConfig): winston.transport | null {
  if (!config.endpoint) {
    logger.warn('Loki endpoint not configured');
    return null;
  }

  try {
    // Dynamic import to avoid breaking if package not installed
    const WinstonLoki = require('winston-loki');
    
    return new WinstonLoki({
      host: config.endpoint,
      labels: config.labels || {},
      json: true,
      batching: true,
      interval: 5, // Batch logs every 5 seconds
    });
  } catch (error: any) {
    logger.warn('winston-loki not installed. Install with: npm install winston-loki', { error: error.message });
    // Return a custom transport that logs to console as fallback
    return new winston.transports.Console({
      format: winston.format.printf((info) => {
        return JSON.stringify({
          ...info,
          _loki_labels: config.labels,
        });
      }),
    });
  }
}

/**
 * Create Elasticsearch transport (requires winston-elasticsearch package)
 * Note: This is a placeholder - install winston-elasticsearch for full support
 */
function createElasticsearchTransport(config: AggregationConfig): winston.transport | null {
  if (!config.endpoint) {
    logger.warn('Elasticsearch endpoint not configured');
    return null;
  }

  try {
    // Dynamic import to avoid breaking if package not installed
    const ElasticsearchTransport = require('winston-elasticsearch');
    
    const esTransportOpts: any = {
      level: 'info',
      clientOpts: {
        node: config.endpoint,
        ...(config.credentials?.username && config.credentials?.password
          ? {
              auth: {
                username: config.credentials.username,
                password: config.credentials.password,
              },
            }
          : {}),
      },
      index: config.index || 'logs-api-server',
      indexTemplate: {
        settings: {
          number_of_shards: 1,
          number_of_replicas: 0,
        },
        mappings: {
          properties: {
        timestamp: { type: 'date' },
        level: { type: 'keyword' },
        message: { type: 'text' },
        service: { type: 'keyword' },
        environment: { type: 'keyword' },
          },
        },
      },
    };

    return new ElasticsearchTransport(esTransportOpts);
  } catch (error: any) {
    logger.warn('winston-elasticsearch not installed. Install with: npm install winston-elasticsearch', { 
      error: error.message 
    });
    return null;
  }
}

/**
 * Create CloudWatch transport (requires winston-cloudwatch package)
 * Note: This is a placeholder - install winston-cloudwatch for full support
 */
function createCloudWatchTransport(config: AggregationConfig): winston.transport | null {
  if (!config.credentials?.accessKeyId || !config.credentials?.secretAccessKey) {
    logger.warn('CloudWatch credentials not configured');
    return null;
  }

  try {
    // Dynamic import to avoid breaking if package not installed
    const CloudWatchTransport = require('winston-cloudwatch');
    
    return new CloudWatchTransport({
      logGroupName: process.env.LOG_AGGREGATION_GROUP || 'api-server',
      logStreamName: config.stream || 'api-server',
      awsRegion: config.credentials.region || 'us-east-1',
      awsAccessKeyId: config.credentials.accessKeyId,
      awsSecretKey: config.credentials.secretAccessKey,
      messageFormatter: ({ level, message, ...meta }) => {
        return JSON.stringify({ level, message, ...meta });
      },
    });
  } catch (error: any) {
    logger.warn('winston-cloudwatch not installed. Install with: npm install winston-cloudwatch', { 
      error: error.message 
    });
    return null;
  }
}

/**
 * Initialize aggregation transport and add to logger
 */
export function initializeAggregation(): void {
  const config = getAggregationConfig();
  
  if (!config.enabled) {
    logger.info('Log aggregation disabled');
    return;
  }

  const transport = createAggregationTransport(config);
  
  if (transport) {
    logger.add(transport);
    logger.info('Log aggregation initialized', { type: config.type, endpoint: config.endpoint });
  } else {
    logger.warn('Failed to initialize log aggregation', { type: config.type });
  }
}
