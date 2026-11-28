export type RazorpayError = { 
    statusCode?: number; 
    error?: { 
        code?: string; 
        description?: string 
    } 
};