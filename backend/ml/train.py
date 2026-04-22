import os
import json
from transformers import AutoModelForCausalLM, AutoTokenizer, TrainingArguments
from peft import LoraConfig, get_peft_model
from trl import SFTTrainer
from datasets import load_dataset

# NOTE: This is the exact script to fine-tune LLaMA-3 locally. 
# Running this requires significant GPU VRAM (e.g., RTX 3090/4090 or A100).
# For the MVP, we are simulating the execution via an Ollama Modelfile.

def main():
    model_id = "meta-llama/Meta-Llama-3-8B-Instruct"
    dataset_path = "dataset.json"
    
    # 1. Load Dataset
    dataset = load_dataset('json', data_files=dataset_path, split='train')
    
    # 2. Format function
    def format_prompt(example):
        return f"Instruction: {example['instruction']}\nAnswer: {example['output']}"
    
    # 3. Load Model and Tokenizer
    tokenizer = AutoTokenizer.from_pretrained(model_id)
    tokenizer.pad_token = tokenizer.eos_token
    
    model = AutoModelForCausalLM.from_pretrained(model_id, device_map="auto", load_in_4bit=True)
    
    # 4. Apply LoRA (PEFT)
    peft_config = LoraConfig(
        r=16,
        lora_alpha=32,
        lora_dropout=0.05,
        target_modules=["q_proj", "v_proj", "k_proj", "o_proj"],
        bias="none",
        task_type="CAUSAL_LM"
    )
    model = get_peft_model(model, peft_config)
    
    # 5. Training Args
    training_args = TrainingArguments(
        output_dir="./results",
        per_device_train_batch_size=2,
        gradient_accumulation_steps=4,
        learning_rate=2e-4,
        logging_steps=10,
        max_steps=200,
        fp16=True,
    )
    
    # 6. Train
    trainer = SFTTrainer(
        model=model,
        train_dataset=dataset,
        peft_config=peft_config,
        formatting_func=format_prompt,
        max_seq_length=512,
        args=training_args,
    )
    
    trainer.train()
    
    # 7. Save Model
    trainer.model.save_pretrained("llama3-support-lora")
    tokenizer.save_pretrained("llama3-support-lora")
    print("Fine-tuning complete. Adapter saved to 'llama3-support-lora'.")
    print("Next step: Merge to GGUF using llama.cpp and load into Ollama.")

if __name__ == "__main__":
    main()
