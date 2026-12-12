#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { workbuddy } from './tools.mjs';
import { privateStore } from './store.mjs';

await workbuddy(privateStore()).connect(new StdioServerTransport());
