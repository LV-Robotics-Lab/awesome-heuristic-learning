// Minimal decoder binding. Input is restricted by the host to hash-verified
// JPEGs from the ten images in the released observation stream.
#include <stdio.h>
#include <stdlib.h>
#include <jpeglib.h>
#define MAX_INPUT (4u * 1024u * 1024u)
#define MAX_PIXELS (1920u * 1080u)
#define EX(name) __attribute__((export_name(#name)))

static unsigned char *packed,*decoded;
static struct jpeg_error_mgr errors;
static void failed(j_common_ptr p) { (void)p; __builtin_trap(); }

EX(source) unsigned char *source(unsigned n) {
    if(n>MAX_INPUT)return NULL;
    if(!packed)packed=malloc(MAX_INPUT);
    return packed;
}

EX(decode) unsigned char *decode(unsigned n,unsigned width,unsigned height){
    struct jpeg_decompress_struct reader={0};
    if(!packed||n>MAX_INPUT||width==0||height==0||height>1080u||width>1920u)return NULL;
    reader.err=jpeg_std_error(&errors);
    errors.error_exit=failed;
    jpeg_create_decompress(&reader);
    jpeg_mem_src(&reader,packed,n);
    if(jpeg_read_header(&reader,TRUE)!=JPEG_HEADER_OK||reader.image_width!=width||reader.image_height!=height)
        __builtin_trap();
    reader.out_color_space=JCS_RGB;
    if(!jpeg_start_decompress(&reader)||reader.output_components!=3
        ||reader.output_width!=width||reader.output_height!=height)__builtin_trap();
    if(!decoded)decoded=malloc(MAX_PIXELS*3);
    if(!decoded)__builtin_trap();
    while(reader.output_scanline<height){
        JSAMPROW row=decoded+reader.output_scanline*width*3;
        if(jpeg_read_scanlines(&reader,&row,1)!=1)__builtin_trap();
    }
    if(!jpeg_finish_decompress(&reader))__builtin_trap();
    jpeg_destroy_decompress(&reader);
    return decoded;
}
