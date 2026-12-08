import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import OpenAI from 'openai';

const app = express();
app.use(helmet());
app.use(cors());

const chatLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: {error: 'Too many requests. Try again later.'}
});

app.use('/chat', chatLimiter);

app.use('/chat', (req, res, next) => {
    const token = process.env.MAMY_ACCESS_TOKEN;

    if (!token) {
        return res.status(503).json({
            error: 'Access security is not configured.'
        });
    }

    if (req.headers.authorization !== 'Bearer ' + token) {
        return res.status(401).json({
            error: 'Unauthorized access.'
        });
    }

    next();
});

app.use(express.json({limit:'1mb'}));
const port = process.env.PORT || 8787;
const client = new OpenAI({apiKey: process.env.OPENAI_API_KEY});
const model = process.env.OPENAI_MODEL || 'gpt-6.2-astra';
const languageNames = {nl:'Dutch',it:'Italian',en:'English'};

app.get('/health',(_req,res)=>res.json({ok:true,service:'Mamy AI API'}));
app.post('/chat',async(req,res)=>{
  try {
    if(!process.env.OPENAI_API_KEY) return res.status(503).json({error:'OPENAI_API_KEY is not configured on the server.'});
    const {messages,language='nl'}=req.body||{};
    if(!Array.isArray(messages)||messages.length===0) return res.status(400).json({error:'messages must be a non-empty array'});
    const safeMessages=messages.slice(-20).map(m=>({role:m.role==='assistant'?'assistant':'user',content:String(m.content||'').slice(0,8000)}));
    const response=await client.responses.create({
      model,
      instructions:`You are Mamy AI, a helpful, friendly multilingual assistant. Reply in ${languageNames[language]||'Dutch'} unless the user explicitly asks for another language. Be clear, useful and honest. Do not claim to have performed actions you have not performed.`,
      max_output_tokens: 2000,
      input:safeMessages
    });
    res.json({reply:response.output_text||'I could not produce a text response. Please try again.'});
  } catch(error) {
    console.error('Mamy AI request failed:',error?.message||error);
    res.status(500).json({error:'The AI request failed. Check the server logs and API configuration.'});
  }
});
app.listen(port,()=>console.log(`Mamy AI API listening on http://localhost:${port}`));
